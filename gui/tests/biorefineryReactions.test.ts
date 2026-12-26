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
  biorefineryReactions.test.ts -- the chapter `biorefinery-reactions` (BACKLOG C215).

  THE DEFECTS THIS WOULD CATCH: a reaction that does not close in atoms or in
  electrons; an equilibrium row that loses carbon or electrons; a word of the text
  (which exit keeps the electrons, what hardly moves, what the ceiling is, that
  nothing is saved with hydrogen from methane) that a new recording contradicts; a
  figure drawn from something else than the rows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import table from "../src/ui/methods/biorefineryReactionsTable.json";
import * as F from "../src/ui/methods/biorefineryReactionsFacts.js";
import { CeilingFigure, DataFigure, ElectronsFigure, EquilibriumFigure, ExitsFigure, HydrogenFigure, OxygenFigure, YieldsFigure } from "../src/ui/methods/BiorefineryReactionsFigures.js";
import { BIOREFINERY_LIMITS, BIOREFINERY_OPENING, BIOREFINERY_QUIZ, BIOREFINERY_STEPS } from "../src/ui/methods/biorefineryReactionsLesson.js";
import { BiorefineryReactionsTool } from "../src/ui/methods/BiorefineryReactionsTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(BiorefineryReactionsTool));
const step = (n: number): string => { const s = BIOREFINERY_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const terms = (r: (typeof table.reactions)[number]): [string, number][] => Object.entries(r.terms as Record<string, number | undefined>).map(([s, nu]) => [s, nu!]);
const count = (h: string, attr: string): number => (h.match(new RegExp(`${attr}=`, "g")) ?? []).length;

describe("atoms, electrons and heats", () => {
  it("every recorded reaction closes in carbon, hydrogen, oxygen and electrons", () => {
    expect(table.reactions.length).toBeGreaterThan(12);
    for (const r of table.reactions) {
      for (const e of ["C", "H", "O"] as const) expect(terms(r).reduce((t, [s, nu]) => t + nu * F.ATOMS[s]![e], 0), `${r.id} ${e}`).toBe(0);
      expect(terms(r).reduce((t, [s, nu]) => t + nu * F.el(s), 0), r.id).toBe(0);
    }
  });
  it("the heat of a reaction is the difference of the heating values, within the rounding of the runs", () => {
    for (const r of table.reactions) {
      const byHand = terms(r).reduce((t, [s, nu]) => t + nu * (F.SPECIES.find((q) => q.id === s)?.hhv ?? 0), 0);
      expect(Math.abs(byHand - r.dH), r.id).toBeLessThan(0.5);
    }
  });
  it("every row of every map holds six carbons and all the electrons of a glucose", () => {
    for (const m of table.maps) for (const r of m.rows) {
      expect(Math.abs(r.CH4 + r.CO + r.CO2 + r.C - 6), `C ${m.water} ${r.t}`).toBeLessThan(0.01);
      expect(Math.abs(8 * r.CH4 + 2 * r.CO + 2 * r.H2 + 4 * r.C - 24), `e ${m.water} ${r.t}`).toBeLessThan(0.05);
      expect(r.H2).toBeLessThanOrEqual(12);
    }
  });
  it("a second route: the handbook sum of the fermentation agrees within 1 kJ, and water carries no electrons", () => {
    expect(Math.abs(F.FERMENTATION_BY_HAND - F.dH("ethanolFermentation"))).toBeLessThan(1); expect(F.el("water")).toBe(0); expect(F.el("CO2")).toBe(0);
  });
});

describe("the words of the sections", () => {
  it("1: three times the heat, more than half oxygen, furfural and ethanol at nearly the same share", () => {
    const s = F.sp("glucose"), h = F.sp("nHexane"); expect(F.perKg(h) / F.perKg(s)).toBeGreaterThan(2.9); expect(F.perKg(h) / F.perKg(s)).toBeLessThan(3.3); expect(F.oxygenShare(s)).toBeGreaterThan(0.5);
    expect(Math.abs(F.oxygenShare(F.sp("ethanol")) - F.oxygenShare(F.sp("furfural")))).toBeLessThan(0.02); expect(F.perKg(F.sp("ethanol"))).toBeGreaterThan(F.perKg(F.sp("furfural")));
    const half = F.perKg(s) / (1 - F.oxygenShare(s)) - F.perKg(s), gap = F.perKg(h) - F.perKg(s); expect(half / gap).toBeGreaterThan(0.45); expect(half / gap).toBeLessThan(0.6);
  });
  it("2: the water line through glucose holds cellulose, HMF, furfural and carbon; fat and ester share a place; the lever gives the carbon yields", () => {
    for (const id of ["cellulose", "hydroxymethylfurfural", "furfural", "graphite"]) expect(F.point(id).y - 2 * F.point(id).x, id).toBeCloseTo(0, 9);
    expect(Math.abs(F.point("triolein").x - F.point("methylOleate").x)).toBeLessThan(0.01); expect(Math.abs(F.point("triolein").y - F.point("methylOleate").y)).toBeLessThan(0.1);
    for (const id of ["ethanol", "methane"]) { const r = F.route(id), x = F.point(r.keep[0]![0]).x; expect((2 - 1) / (2 - x)).toBeCloseTo(F.carbonYield(r), 9); }
  });
  it("3: 24, 12 and 8 electrons; dehydration keeps the degree of reduction; the band and the three outside it", () => {
    expect(["glucose", "ethanol", "CH4"].map(F.el)).toEqual([24, 12, 8]); for (const id of ["furfural", "aceticAcid", "graphite", "cellulose"]) expect(F.perCarbon(id), id).toBeCloseTo(4, 9);
    expect(F.ORGANIC.length).toBe(17); expect(F.BAND.high / F.BAND.low).toBeLessThan(1.15); expect(step(3)).toMatch(/It is no law/);
    for (const id of ["H2", "CO"]) expect(F.perElectron(F.sp(id))).toBeGreaterThan(1.1 * F.BAND.high); expect(F.perElectron(F.sp("graphite"))).toBeLessThan(F.BAND.low);
  });
  it("4: the energy bar hardly moves without bought hydrogen, except for carbon; mass and carbon change", () => {
    const r = ["lactic", "ethanol", "butanol", "methane", "hexaneAlone"].map(F.route), e = r.map(F.energyYield), m = r.map(F.massYield); expect(Math.min(...e)).toBeGreaterThan(0.93); expect(Math.max(...e)).toBeLessThan(0.98); expect(Math.max(...m) - Math.min(...m)).toBeGreaterThan(0.6);
    expect(F.energyYield(F.route("char"))).toBeLessThan(0.86); expect(F.perKg(F.sp("lacticAcid"))).toBeLessThan(F.perKg(F.sp("glucose")));
    expect(F.energyYield(F.route("ethanol"))).toBeCloseTo(F.perElectron(F.sp("ethanol")) / F.perElectron(F.sp("glucose")), 9); expect(step(4)).toMatch(/the equality tests nothing/);
  });
  it("5: hexane without bought hydrogen reaches the ceiling and no route without hydrogen passes it", () => {
    expect(F.carbonYield(F.route("hexaneAlone"))).toBeCloseTo(F.ceiling("glucose", "nHexane"), 9);
    for (const r of F.ROUTES.filter((q) => q.h2 === 0)) expect(F.carbonYield(r)).toBeLessThan(F.ceiling(r.feed, r.keep[0]![0]) + 1e-9);
    expect(F.ceiling("glucose", "succinicAcid")).toBeGreaterThan(1); expect(F.perCarbon("methylOleate")).toBeGreaterThan(F.perCarbon("glucose"));
  });
  it("6: the two ends of the control are the two recorded reactions, and the heat between them follows", () => {
    expect(F.blend(7).carbon).toBeCloseTo(1, 9); expect(F.blend(0).carbon).toBeCloseTo(F.ceiling("glucose", "nHexane"), 9); expect(Math.abs(F.blend(7).heat + F.dH("glucoseHexane"))).toBeLessThan(0.5);
    expect(Math.abs(19 * F.blend(0).heat + F.dH("glucoseHexaneAlone"))).toBeLessThan(5);
    const a = F.hydrogenPerKg(F.route("octadecane")), b = F.hydrogenPerKg(F.route("heptadecane")), s = F.hydrogenPerKg(F.route("hexaneBought")); expect(a / s).toBeGreaterThan(0.3); expect(a / s).toBeLessThan(0.38); expect(b / a).toBeCloseTo(0.5, 6);
  });
  it("6: hydrogen from methane saves CO2 by stoichiometry and nothing once its heat is counted", () => {
    const h = F.blend(7).h2Grams, saved = F.blend(0).co2; expect(F.CO2_PER_H2).toBeCloseTo(5.46, 2); expect(h * F.CO2_PER_H2).toBeLessThan(saved); expect(h * F.CO2_PER_H2_FIRED).toBeGreaterThan(saved);
  });
  it("7: carbon is the deepest, methane next, ethanol above; equal parts without carbon; hydrogen and CO when hot; methane back under pressure", () => {
    const G = ["glucoseChar", "methaneFermentation", "ethanolFermentation"].map(F.dG); expect(G).toEqual([...G].sort((a, b) => a - b)); for (const id of ["aceticFermentation", "butanolFermentation"]) expect(F.dG(id)).toBeLessThan(0);
    const c = F.at(400, 6, false); expect(c.CH4).toBeCloseTo(3, 1); expect(c.CO2).toBeCloseTo(3, 1); expect(F.at(400, 0, true).C / 6).toBeGreaterThan(0.7);
    const h = F.at(1000, 6, true); expect(h.H2 + h.CO).toBeGreaterThan(3 * (h.CO2 + h.CH4)); expect(F.at(1000, 6, true, 30).CH4).toBeGreaterThan(20 * h.CH4); expect(F.hydrogenPotential(h)).toBeCloseTo(12, 1); expect(F.gasEnergy(h)).toBeGreaterThan(1.1);
    for (const m of table.maps.filter((q) => q.carbon && q.water === 18)) for (const r of m.rows) expect(r.C).toBeLessThan(0.01);
  });
  it("8: the rings carry no heat, and the note about the two acids is what the run said", () => { for (const s of F.FORMULAS) expect(F.SPECIES.some((q) => q.id === s.id), s.id).toBe(false); expect(F.NOT_LOADED).toBeTruthy(); expect(F.sp("lacticAcid").source).toBe("hand"); expect(F.sp("succinicAcid").source).toBe("hand"); });
  it("9: hexane with hydrogen wins on carbon and loses on energy yield; methane has the lowest mass; more is bought than gained", () => {
    const x = F.route("hexaneBought"), others = ["ethanol", "butanol", "methane", "hexaneAlone"].map(F.route); for (const r of others) { expect(F.carbonYield(x)).toBeGreaterThan(F.carbonYield(r)); expect(F.energyYield(x)).toBeLessThan(F.energyYield(r)); expect(F.massYield(F.route("methane"))).toBeLessThanOrEqual(F.massYield(r)); }
    expect(F.hydrogenEnergy(x)).toBeGreaterThan(F.megajoules(x) - F.megajoules(F.route("ethanol")));
  });
});

describe("the page and its figures", () => {
  it("nine sections with one example each, four problems, seven questions with four distinct options", () => {
    expect(BIOREFINERY_STEPS.length).toBe(9); expect([...new Set([...page.matchAll(/Example (\d)\./g)].map((m) => Number(m[1])))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(count(page, "data-problem")).toBe(4); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(BIOREFINERY_LIMITS.length).toBe(6); expect(BIOREFINERY_OPENING).toMatch(/hydrogen has to be bought/);
    expect(BIOREFINERY_QUIZ.length).toBe(7); for (const q of BIOREFINERY_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); }
  });
  it("each exit lights its own family", () => {
    const lit = (e: "water" | "hydrogen" | "CO2"): string[] => [...html(createElement(ExitsFigure, { exit: e })).matchAll(/data-lit="(\w+)"/g)].map((m) => m[1]!);
    expect(lit("water")).toEqual(["glucose", "cellulose", "hydroxymethylfurfural", "furfural", "graphite"]); expect(lit("CO2")).toEqual(["glucose", "ethanol", "CH4", "CO2"]); expect(lit("hydrogen")).toContain("sorbitol");
  });
  it("the bars of the hydrogen figure balance at every position of the control", () => {
    for (let n = 0; n <= 7; n += 0.5) { const v = [...html(createElement(HydrogenFigure, { n })).matchAll(/data-part="(\w+)" data-mj="([\d.]+)"/g)].map((m) => Number(m[2])), total = v.reduce((a, b) => a + b, 0), b = F.blend(n); expect(total / 2).toBeCloseTo((b.fromSugar + b.fromH2) / F.sp("glucose").M, 3); }
  });
  it("every map and every other figure can be drawn", () => {
    for (const water of F.WATERS) for (const carbon of [true, false]) expect(html(createElement(EquilibriumFigure, { water, carbon }))).not.toMatch(/NaN/);
    for (const fig of [OxygenFigure, ElectronsFigure, YieldsFigure, CeilingFigure, DataFigure]) expect(html(createElement(fig))).not.toMatch(/NaN|undefined/);
    expect(count(html(createElement(YieldsFigure)), "data-yield")).toBe(18);
  });
});
