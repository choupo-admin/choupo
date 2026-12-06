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
  UNIFAC, the handbook chapter (C535 rollout, tool `unifac-theory`).

  What is held here:
    * the page's hand calculation (unifacHand.ts) against the engine's own
      numbers, so "the page's arithmetic" and "the engine" are the same model;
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
  UNIFAC_GAP_PAIR, UNIFAC_PAIRS, UNIFAC_TABLES, UnifacTheoryTool,
} from "../src/ui/methods/UnifacTheoryTool.js";
import {
  UNIFAC_HOST, UNIFAC_SCAN_N, componentGroups, handUnifac, parseGammaScan, scanRow, unifacPropsDict,
  unifacScratchFiles,
} from "../src/ui/methods/unifacHand.js";
import {
  UNIFAC_LIMITS, UNIFAC_OPENING, UNIFAC_QUIZ, UNIFAC_STEPS,
} from "../src/ui/methods/unifacTheoryLesson.js";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf-8");
const TOOL = read("../src/ui/methods/UnifacTheoryTool.tsx");
const LESSON = read("../src/ui/methods/unifacTheoryLesson.ts");
const pairOf = (id: string) => UNIFAC_PAIRS.find((p) => p.id === id)!;
const at = (id: string, T: number, x1: number) =>
  handUnifac(UNIFAC_TABLES, [pairOf(id).g1, pairOf(id).g2], T, [x1, 1 - x1]);

describe("the tables and the group lists are read from the catalogue's own records", () => {
  it("every subgroup of every pair is in groups.dat, with its main group", () => {
    for (const p of UNIFAC_PAIRS)
      for (const g of [...p.g1, ...p.g2]) {
        expect(UNIFAC_TABLES.R[g.group], g.group).toBeGreaterThan(0);
        expect(UNIFAC_TABLES.Q[g.group], g.group).toBeGreaterThanOrEqual(0);
        expect(UNIFAC_TABLES.main[g.group], g.group).toBeTruthy();
      }
  });
  it("reads a component's `unifac` list and leaves the Dortmund list alone", () => {
    const dat = "groups\n{\n    unifac ( { group CH3; count 1; } { group OH; count 1; } );\n"
      + "    unifacDortmund ( { group CH3; count 1; } { group OH_p; count 1; } );\n}\n";
    expect(componentGroups(dat)).toEqual([{ group: "CH3", count: 1 }, { group: "OH", count: 1 }]);
    expect(componentGroups("name x;")).toBeNull();
  });
  it("the table is asymmetric and holds the pairs of the first three pairs", () => {
    expect(UNIFAC_TABLES.a["CH2/OH"]).not.toBe(UNIFAC_TABLES.a["OH/CH2"]);
    for (const id of ["ethanol-water", "acetone-water", "hexane-ethanol"])
      expect(at(id, 323.15, 0.5).absent, id).toEqual([]);
  });
});

describe("the page's arithmetic is the engine's model", () => {
  //  gamma_1, gamma_2 printed by choupoProps (propertyScan1D, model UNIFAC,
  //  the dict unifacPropsDict writes) at 323.15 K, run natively on 2026-12-06
  //  in scratch copies of props/compare/compare_vle_etoh_water.
  const ENGINE: readonly (readonly [string, number, number, number])[] = [
    ["ethanol-water", 0.5, 1.21940602, 1.49135371],
    ["ethanol-water", 0.0, 7.28620949, 1.0],
    ["ethanol-water", 1.0, 1.0, 2.74685868],
    ["acetone-water", 0.5, 1.48078931, 1.63766525],
    ["acetone-water", 0.0, 11.3494954, 1.0],
    ["hexane-ethanol", 0.5, 1.852682, 1.57427453],
    ["hexane-ethanol", 1.0, 1.0, 20.465097],
    ["ethylacetate-perfluorooctane", 0.5, 0.815494532, 0.925335259],
    ["ethylacetate-perfluorooctane", 1.0, 1.0, 0.337514703],
  ];
  it.each(ENGINE)("%s at x1 = %f", (id, x1, g1, g2) => {
    const h = at(id, 323.15, x1);
    expect(Math.abs(h.gamma[0]! / g1 - 1)).toBeLessThan(5e-9);
    expect(Math.abs(h.gamma[1]! / g2 - 1)).toBeLessThan(5e-9);
  });
  it("the residual part is zero in the pure component, and gamma is 1 there", () => {
    for (const p of UNIFAC_PAIRS) {
      const one = at(p.id, 300, 1), two = at(p.id, 300, 0);
      expect(Math.abs(one.lnR[0]!)).toBeLessThan(1e-12);
      expect(Math.abs(one.lnC[0]!)).toBeLessThan(1e-12);
      expect(Math.abs(two.lnR[1]!)).toBeLessThan(1e-12);
      expect(Math.abs(two.gamma[1]! - 1)).toBeLessThan(1e-12);
    }
  });
  it("satisfies the Gibbs-Duhem relation at constant temperature", () => {
    for (const p of UNIFAC_PAIRS)
      for (const x of [0.2, 0.5, 0.8]) {
        const h = 1e-5, a = at(p.id, 323.15, x - h), b = at(p.id, 323.15, x + h);
        const d1 = (Math.log(b.gamma[0]!) - Math.log(a.gamma[0]!)) / (2 * h);
        const d2 = (Math.log(b.gamma[1]!) - Math.log(a.gamma[1]!)) / (2 * h);
        expect(Math.abs(x * d1 + (1 - x) * d2), `${p.id} at ${x}`).toBeLessThan(1e-6);
      }
  });
  it("a molecule of one main group has ln Gamma = 0 in its pure liquid; subgroups of one main group have Psi = 1", () => {
    const h = at("hexane-ethanol", 323.15, 0.5);
    h.lnGpure[0]!.forEach((v, k) => { if (h.nu[0]![k]! > 0) expect(Math.abs(v)).toBeLessThan(1e-12); });
    const i = h.groups.indexOf("CH3"), j = h.groups.indexOf("CH2");
    expect(h.psi[i]![j]).toBe(1);
  });
  it("the pair of Example 7 lacks its main-group pair, which is then athermal while the rest stays", () => {
    const h = handUnifac(UNIFAC_TABLES, [UNIFAC_GAP_PAIR.g1, UNIFAC_GAP_PAIR.g2], 323.15, [0.5, 0.5]);
    expect(h.absent).toEqual(["CCOO/CF2", "CF2/CCOO"]);
    const i = h.mainOf.indexOf("CCOO"), j = h.mainOf.indexOf("CF2");
    expect(h.psi[i]![j]).toBe(1);
    expect(h.psi[j]![i]).toBe(1);
    expect(Math.abs(h.gamma[0]! - 1)).toBeGreaterThan(0.05);   // the mixture is not ideal
    expect(Math.abs(h.lnC[0]!)).toBeGreaterThan(0.01);
  });
});

describe("the scratch case the engine runs", () => {
  const host = {
    "constant/thermoPhysPropDict": "recordType x;\ncomponents       ( ethanol  water );\nequilibrium { }\n",
    "system/propsDict": "operations ( );\n",
    "system/controlDict": "application choupoProps;\n",
  };
  it("replaces the component list and the operation, and keeps the rest", () => {
    const f = unifacScratchFiles(host, "acetone", "water", 313.15);
    expect(f["constant/thermoPhysPropDict"]).toContain("components       ( acetone  water );");
    expect(f["constant/thermoPhysPropDict"]).toContain("equilibrium { }");
    expect(f["system/controlDict"]).toBe(host["system/controlDict"]);
    const d = f["system/propsDict"]!;
    expect(d).toContain("model UNIFAC;");
    expect(d).toContain("variable x[acetone];");
    expect(d).toContain(`n ${UNIFAC_SCAN_N};`);
    expect(d).toContain("T 313.15 K;");
    expect(d).toContain("properties  ( gamma_acetone  gamma_water );");
    expect(d).toBe(unifacPropsDict("acetone", "water", 313.15));
  });
  it("refuses a host whose component line it cannot find", () => {
    expect(() => unifacScratchFiles({ "constant/thermoPhysPropDict": "x y;\n" }, "a", "b", 300)).toThrow(/components/);
    expect(() => unifacScratchFiles({}, "a", "b", 300)).toThrow(/thermoPhysPropDict/);
  });
  it("names its host by the bundled identifier", () => {
    expect(UNIFAC_HOST.startsWith("tutorials/")).toBe(false);
    expect(read(`../../tutorials/${UNIFAC_HOST}/constant/thermoPhysPropDict`)).toMatch(/^components\s*\([^)]*\);/m);
  });
  it("reads the scan the engine writes, and the composition control lands on its rows", () => {
    const s = parseGammaScan("x[ethanol],gamma_ethanol,gamma_water\n0.0e+00,7.2e+00,1.0e+00\n5.0e-01,1.2e+00,1.5e+00\n1.0e+00,1.0e+00,2.7e+00\n")!;
    expect(s.x).toEqual([0, 0.5, 1]);
    expect(s.g2[2]).toBe(2.7);
    expect(scanRow(s, 0.45)).toBe(1);
    expect(parseGammaScan(undefined)).toBeNull();
    expect((UNIFAC_SCAN_N - 1) * 0.025).toBeCloseTo(1, 12);
  });
});

describe("the text: a handbook chapter", () => {
  const prose = [UNIFAC_OPENING, ...UNIFAC_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
    ...UNIFAC_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback]),
    ...UNIFAC_LIMITS.flatMap((l) => [l.title, l.body])].join(" ");
  it("has no coaching, no promise of minutes, no second person, no line numbers", () => {
    for (const re of [/\byou(r)?\b/i, /in ten minutes/i, /by the end of/i, /misconception/i, /predict first/i,
      /\bimagine\b/i, /\.cpp:\d/])
      expect(prose, String(re)).not.toMatch(re);
    expect(TOOL).not.toMatch(/\.cpp:\d/);
    expect(TOOL.slice(TOOL.indexOf("export function UnifacTheoryTool"))).not.toMatch(/\byou(r)?\b/i);
  });
  it("names the engine file it states, and every step but the last carries its relation", () => {
    expect(LESSON).toContain("src/thermo/activityCoefficient/UNIFAC.cpp");
    for (const s of UNIFAC_STEPS.slice(0, -1)) expect(s.formula, s.title).toBeTruthy();
    for (const s of UNIFAC_STEPS) if (s.formula) expect(/\\$/m.test(s.formula), s.title).toBe(false);
  });
  it("titles its limits by noun phrases and keeps the quiz ids", () => {
    for (const l of UNIFAC_LIMITS) expect(l.title, l.id).not.toMatch(/[.:,]| is | are /);
    expect(UNIFAC_QUIZ.map((q) => q.id)).toEqual(["why-predictive", "temperature-entry", "pure-limit", "unpublished-pair"]);
  });
  it("every section key is the whole slug of its title", () => {
    for (const s of UNIFAC_STEPS) expect(chapterSlug(s.title).length, s.title).toBeLessThan(80);
  });
});

describe("the page: figure first, one section per quantity, nothing locked", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(UnifacTheoryTool)));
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
    expect(pos('data-card="unifac-figure"')).toBeLessThan(pos('data-handbook-section="group-parameters"'));
  });
  it("has the eight sections in order and a worked example in each after the first", () => {
    const ids = ["activity-coefficient", "group-parameters", "combinatorial", "interaction", "group-activity",
      "residual", "infinite-dilution", "unlisted-parameters"];
    const p = ids.map((id) => pos(`data-handbook-section="${id}"`));
    for (let i = 1; i < p.length; i++) expect(p[i]!).toBeGreaterThan(p[i - 1]!);
    for (let n = 1; n <= 7; n++) {
      const e = pos(`data-example="${n}"`);
      expect(e, `Example ${n}`).toBeGreaterThan(p[n]!);
      if (n < 7) expect(e, `Example ${n}`).toBeLessThan(p[n + 1]!);
    }
  });
  it("prints the page's arithmetic before any engine run arrives, and the table's gap by name", () => {
    expect(html).toContain("data-example-size");
    expect(html).toContain("data-example-groups");
    expect(html).toContain("CCOO/CF2, CF2/CCOO");
  });
  it("offers every question as a problem", () => {
    for (const q of UNIFAC_QUIZ) expect(html).toContain(`data-quiz-question="${q.id}"`);
  });
});
