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
  electrolytePropertyLedger -- the chapter `electrolyte-property-ledger`
  (BACKLOG C1050, part 2).  Defects it would catch: a sign lost between GE, L
  and SE; a ledger row whose sum no longer gives what the engine's heater,
  mixer or entropy balance returns; an evaporator whose boiling point does not
  follow the water activity of the set; a headline number that moved away from
  the recorded rows; a section of the ledger that shows a row before the
  section that finds it.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { CURRICULUM_TREE, isChapterRef, isTreeNode, type TreeNode } from "../src/ui/methods/curriculumTree.js";
import {
  AREA, BLEND, BY_M, BY_T, CP_E, DUTY, GAMMA_WATER, HALITE, HEATER, H_SALT_RUN, K_SP, LEDGER, L_50, L_STATE, MEASURED, MIXER, M_KNOB, M_W, NU, PAIRS, PI, PI_IDEAL, PROPS_CASE, R, RISE, RISE_3, RISE_6, SALT, SATURATED,
  STATE, STOPS, STRONG, STRONG_CUT, S_E, S_SALT, S_SALT_RUN, TO_3, TO_6, TS_E, T_ZERO, areaFor, f, idealAw, ionProduct, rowAt,
} from "../src/ui/methods/electrolytePropertyLedgerFacts.js";
import { FIGURE_IDS, RangesFigure } from "../src/ui/methods/electrolytePropertyLedgerFigures.js";
import { EPL_ENGINE_SOURCES, EPL_LIMITS, EPL_STEPS } from "../src/ui/methods/electrolytePropertyLedgerLesson.js";
import { EPL_QUIZ } from "../src/ui/methods/electrolytePropertyLedgerQuiz.js";
import T from "../src/ui/methods/electrolytePropertyLedgerTable.json";
import ElectrolytePropertyLedgerTool from "../src/ui/methods/ElectrolytePropertyLedgerTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(tol);
const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(ElectrolytePropertyLedgerTool)));

describe("one function, its slopes", () => {
  it("GE is RT nu m (ln gamma + 1 - phi), and the osmotic coefficient is the water activity, on every row", () => {
    for (const r of [STATE, SATURATED, ...BY_M, ...BY_T]) {
      near(r.gE, R * r.T * NU * r.m * (Math.log(r.gamma) + 1 - r.phi), 0.02);
      near(Math.log(r.aw), -r.phi * NU * r.m * M_W, 1e-6);
      near(r.charges + r.rest, Math.log(r.gamma), 1e-6);
    }
  });
  it("GE and the osmotic coefficient obey Gibbs-Duhem: d(GE/RT nu)/dm = ln gamma", () => {
    const g = (r: { m: number; gamma: number; phi: number }): number => r.m * (Math.log(r.gamma) + 1 - r.phi);
    for (let i = 11; i < BY_M.length - 1; i++) near((g(BY_M[i + 1]!) - g(BY_M[i - 1]!)) / (BY_M[i + 1]!.m - BY_M[i - 1]!.m), Math.log(BY_M[i]!.gamma), 0.006);
  });
  it("the slope of GE/T in 1/T is L, the slope of GE in T is -SE", () => {
    for (let i = 1; i < BY_T.length - 1; i++) {
      const a = BY_T[i - 1]!, r = BY_T[i]!, b = BY_T[i + 1]!;
      if (Math.abs(b.T - r.T - (r.T - a.T)) > 1e-9) continue;
      near((b.gE / b.T - a.gE / a.T) / (1 / b.T - 1 / a.T), r.Lphi * r.m, 45);        // a difference over 20 K; the bend of L costs 42 J at 283 K and less elsewhere
      near((b.gE - a.gE) / (b.T - a.T), -(r.Lphi * r.m - r.gE) / r.T, 0.12);
    }
  });
});

describe("the ledger gives what the engine's units return", () => {
  it("the heater: water, ions and the change of L add up to its duty, and L to its aqueous part", () => {
    near(DUTY.sum, HEATER.duty, 5e-4); near(DUTY.model, HEATER.aqueous, 5e-5);
  });
  it("the entropy: ions, dilution and SE add up to the difference between brine and water", () => { near(S_SALT, S_SALT_RUN, 0.01); });
  it("the enthalpy: ions and L add up to the difference between brine and water", () => { near(SALT.h + L_STATE / 1000, H_SALT_RUN, 0.003); });
  it("the mixer held at one temperature takes in the change of L", () => { near(BLEND.heat, MIXER.Q * 1000, 0.02); });
  it("the evaporator boils where a_w Psat reaches the pressure, and its water and energy balances close", () => {
    for (const e of [TO_3, TO_6]) {
      near(e.aw * e.Psat, e.P, 10); near(e.vapor, 1 - e.m_in / e.m_out, 1e-6); near(e.H_strong + e.H_vapor - e.H_feed, e.duty, 0.01);
    }
  });
  it("the saturated brine of the set meets the solubility product of the record within 2 %", () => { near(ionProduct(SATURATED) / K_SP, 1, 0.02); expect(ionProduct(rowAt(6))).toBeLessThan(K_SP); });
});

describe("headline numbers", () => {
  it("are the recorded rows", () => {
    near(STATE.gamma, 0.62903, 1e-5); near(STATE.phi, 0.92324, 1e-5); near(STATE.aw, 0.96728, 1e-5); near(STATE.gE, -1917.8, 0.05); near(L_STATE, -196.9, 0.05); near(TS_E, 1720.9, 0.05); near(S_E, 5.77, 0.005);
    near(CP_E, 42.1, 0.05); near(T_ZERO - 273.15, 29.3, 0.1); near(GAMMA_WATER, 1.00213, 1e-5); near(PI, 45.6, 0.05); near(PI_IDEAL, 49.4, 0.05); near(RISE, 0.995, 1e-3); near(RISE_3, 3.278, 1e-3); near(RISE_6, 7.644, 1e-3);
    near(idealAw(1), 0.9646, 5e-5); expect(L_50).toBeGreaterThan(0); expect(L_STATE).toBeLessThan(0);
  });
  it("the state is the golden row of the witness case", () => {
    const gold = readFileSync(join(ROOT, "tutorials", PROPS_CASE, "expected"), "utf8");
    for (const v of [STATE.gamma, STATE.phi, STATE.aw]) expect(gold.split(/\s+/).map(Number).some((x) => Math.abs(x - v) < 2e-7), String(v)).toBe(true);
    expect(gold.split(/\s+/).map(Number).some((x) => Math.abs(x - STATE.Lphi) < 1e-3)).toBe(true);
  });
  it("Problem 1: the omission of the ions and that of L have opposite signs, and the pure-water guess is nearest", () => {
    const c = STRONG_CUT, off = (v: number): number => v / STRONG.duty - 1;
    expect(off(c.noIons)).toBeGreaterThan(0.05); expect(off(c.noModel)).toBeLessThan(-0.05); expect(Math.abs(off(c.water))).toBeLessThan(0.03);
    near(c.water * 3600 / (STRONG.flows.water * 18.01528 * c.dT), DUTY.water / DUTY.dT, 0.005);
  });
  it("Problem 3: 3 mol/kg fits in 40 m2 and 6 does not", () => { expect(areaFor(TO_3)).toBeLessThan(40); expect(areaFor(TO_6)).toBeGreaterThan(80); near(areaFor(TO_3, TO_3.T_water) / areaFor(TO_3), 2 / 3, 0.02); expect(AREA.steam).toBeGreaterThan(TO_6.T_boil); });
  it("the three units that stop say why", () => { expect(STOPS.module).toContain("set 'Thomsen1996'"); expect(STOPS.solid).toContain("admitted solid phases"); expect(STOPS.mixer).toContain("liquidHeatCapacity"); });
  it("the control stays inside the solubility and always finds its own row", () => {
    expect(M_KNOB.max).toBeLessThan(HALITE.solubility);
    for (let m = M_KNOB.min; m <= M_KNOB.max + 1e-9; m += M_KNOB.step) near(rowAt(m).m, m, 1e-9);
  });
});

describe("the page", () => {
  const html = page();
  it("holds seven figures, eight examples, four problems with solutions, seven questions", () => {
    for (const id of FIGURE_IDS) expect(html, id).toContain(`data-figure="${id}"`);
    expect(FIGURE_IDS.length).toBe(7);
    for (let i = 1; i <= 8; i++) expect(html).toContain(`Example ${i}. `);
    expect((html.match(/data-problem="/g) ?? []).length).toBe(4); expect((html.match(/Worked solution/g) ?? []).length).toBe(4);
    expect(EPL_QUIZ.length).toBe(7); expect(EPL_STEPS.length).toBe(8);
  });
  it("the ledger shows a row only from the section that finds it, and is whole in section 6", () => {
    for (let n = 1; n <= 6; n++) {
      const part = html.split(`data-ledger="${n}"`)[1]!.split("</table>")[0]!, known = LEDGER.filter((r) => r.section <= n);
      expect((part.match(/data-known="true"/g) ?? []).length).toBe(known.length);
      for (const r of LEDGER) expect(part.includes(r.value), `${r.id} in ${n}`).toBe(known.includes(r));
    }
    expect(LEDGER.map((r) => r.section)).toEqual([1, 2, 3, 4, 4, 5, 6]);
  });
  it("the bars of Example 3 stand on the recorded row for every position of the control", () => {
    for (const r of BY_M.filter((q) => q.m >= M_KNOB.min)) {
      const svg = renderToStaticMarkup(createElement(MantineProvider, null, createElement(RangesFigure, { row: r })));
      expect(svg).toContain(`γ± = ${f(r.gamma, 3)}`);
      for (const v of [r.charges, r.rest, Math.log(r.gamma)]) expect(Math.abs(v)).toBeLessThan(0.7);
    }
  });
  it("the limit on distance from measurement says what the rows say: 4 % and 1 % low at 1 mol/kg, then the osmotic coefficient 3 % high at 3", () => {
    const off = (m: number, k: "gamma" | "phi"): number => 100 * (rowAt(m)[k] / T.measured.find((x) => x.m === m)![k] - 1);
    expect([off(1, "gamma"), off(1, "phi"), off(3, "phi")].map(Math.round)).toEqual([-4, -1, 3]);
    expect(Math.abs(off(3, "gamma"))).toBeLessThan(2);
    const body = EPL_LIMITS.find((l) => l.id === "deviation")!.body;
    for (const w of ["about 4 % below", "about 1 % low", "about 3 % high"]) expect(body).toContain(w);
  });
  it("the answers of the quiz follow the numbers", () => {
    const q = (id: string): string => { const x = EPL_QUIZ.find((e) => e.id === id)!; return x.options[x.correct]!; };
    expect(q("epl-water")).toContain(f(STATE.aw, 4)); expect(q("epl-enthalpy")).toContain("feeling each other"); expect(q("epl-sign")).toContain("nothing");
    expect(q("epl-zero")).toContain("does not exist"); expect(q("epl-capacity")).toContain("change of L"); expect(q("epl-pairs")).toContain("fitted too"); expect(q("epl-solid")).toContain("solubility product");
    expect(MEASURED.some((r) => r.m === 6)).toBe(true); expect(PAIRS.some((p) => p.i === "Cl" && p.j === "Na" && !p.fixed)).toBe(true);
  });
  it("stands after the temperature chapter, live, with its Theory Guide section and its engine lines", () => {
    const nodes: TreeNode[] = []; const walk = (n: TreeNode): void => { nodes.push(n); for (const c of n.children) if (isTreeNode(c)) walk(c); };
    walk(CURRICULUM_TREE);
    const chapters = nodes.find((n) => n.id === "electrolyte-model-choice")!.children.filter(isChapterRef).map((c) => c.tool as string);
    expect(chapters.indexOf("electrolyte-property-ledger")).toBe(chapters.indexOf("electrolyte-temperature") + 1);
    const tool = METHOD_TOOLS.find((m) => m.id === "electrolyte-property-ledger")!;
    expect(tool.status).toBe("live"); expect(readFileSync(join(ROOT, "docs/theoryGuide.tex"), "utf8")).toContain(`\\label{${tool.theory}}`);
    expect(existsSync(join(ROOT, "tutorials", STRONG.case))).toBe(true);
    for (const s of Object.values(EPL_ENGINE_SOURCES)) expect(readFileSync(join(ROOT, s.file), "utf8").split("\n")[s.line - 1]).toContain(s.contains);
  });
});
