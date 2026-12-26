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
  chemicalNetwork.test.ts -- the chapter `chemical-network` (BACKLOG C139).

  THE DEFECTS THIS WOULD CATCH: a unit value built on a figure that Eurostat
  rounded so coarsely that it says nothing (chlorine in 2023); a word of the text
  that a new recording or a new pull contradicts (which spread is negative, which
  year the chlorine alone pays the current, what of the steam is left); a price
  printed without its year or its sentence; a figure drawn from something else
  than the table.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/chemicalNetworkFacts.js";
import { CARDS, CargoFigure, CausticFigure, InsideFigure, PlacesFigure, WalkFigure } from "../src/ui/methods/ChemicalNetworkFigures.js";
import { NETWORK_LIMITS, NETWORK_OPENING, NETWORK_QUIZ, NETWORK_STEPS } from "../src/ui/methods/chemicalNetworkLesson.js";
import { ChemicalNetworkTool } from "../src/ui/methods/ChemicalNetworkTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(ChemicalNetworkTool));
const step = (n: number): string => { const s = NETWORK_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="(-?[\\d.]+)"`, "g"))].map((m) => Number(m[1]));
const YEARS = [2019, 2020, 2021, 2022, 2023, 2024];

describe("the recipes", () => {
  it("1: every recipe is at least the least of its equation, and what enters is what leaves", () => {
    expect(F.RECIPE.aniline.nitrobenzene).toBeGreaterThan(F.FLOOR.nitrobenzene); expect(F.RECIPE.aniline.hydrogen).toBeGreaterThan(F.FLOOR.hydrogenAniline);
    expect(F.RECIPE.benzene.toluene).toBeGreaterThan(F.FLOOR.toluene); expect(F.RECIPE.acetone.isopropanol).toBeGreaterThan(F.FLOOR.isopropanol); expect(F.H2_NH3).toBeGreaterThan(F.FLOOR.hydrogenAmmonia);
    for (const c of CARDS) expect(c.in.reduce((s, p) => s + p.v, 0)).toBeCloseTo(c.out.reduce((s, p) => s + p.v, 0), 9);
  });
  it("1: the cell closes its mass by a second route, and more than half of what leaves is no chlorine", () => {
    const r = F.RECIPE.chlorine; expect(Math.abs(r.salt + r.water - 1 - r.caustic - r.hydrogen)).toBeLessThan(1e-4);
    expect(r.caustic).toBeCloseTo(2 * 39.997 / 70.906, 3); expect((r.caustic + r.hydrogen) / (1 + r.caustic + r.hydrogen)).toBeGreaterThan(0.5);
    for (const id of ["aniline", "benzene", "acetone"]) { const c = CARDS.find((q) => q.id === id)!; expect(c.out[1]!.v).toBeLessThan(1); }
  });
  it("1: the acetone plant loses its product in the gas, not in the reactor", () => {
    expect(F.ACETONE.gas_acetone_kg_h + F.ACETONE.acetone_kg_h).toBeGreaterThan(0.99 * F.ACETONE.made_kg_h); expect(F.ANILINE.converted).toBeGreaterThan(0.999);
  });
});

describe("the public figures", () => {
  it("a unit value lies in its band, a rounded one keeps two digits, a coarse one is refused", () => {
    for (const p of ["chlorine", "caustic", "dichloroethane", "pvc", "ethylene", "benzene", "toluene", "aniline", "urea"] as const) for (const y of YEARS) {
      const u = F.unitValue(p, y); if (!u) continue;
      expect(u.v, `${p} ${y}`).toBeGreaterThan(0.98 * u.low); expect(u.v, `${p} ${y}`).toBeLessThan(1.02 * u.high); expect(u.high).toBeLessThanOrEqual(2 * u.low);
      if (u.rounded) expect(Number(u.v.toPrecision(2))).toBe(u.v);
    }
    expect(F.unitValue("chlorine", 2023)).toBeNull(); expect(F.unitValue("vinylChloride", 2024)).toBeNull();
  });
  it("2: every point lies above the line of the gas, further above in the dear year, and two routes agree on the share it explains", () => {
    for (const y of F.AMMONIA_YEARS) expect(F.ammoniaImport(y)).toBeGreaterThan(1.5 * F.GAS_NH3 * F.gas(y));
    for (const y of F.UREA_YEARS) expect(F.uv("urea", y)).toBeGreaterThan(1.5 * F.GAS_UREA * F.gas(y));
    const above = (y: number): number => F.ammoniaImport(y) - F.GAS_NH3 * F.gas(y); for (const y of F.AMMONIA_YEARS) if (y !== 2022) expect(above(2022)).toBeGreaterThan(above(y));
    const w = F.WALK; expect(Math.abs(w.ammonia / w.ammoniaSeen - w.urea / w.ureaSeen)).toBeLessThan(0.02); expect(Math.abs(w.ammoniaSeen * F.NH3_UREA - w.ureaSeen)).toBeLessThan(20);
    expect(F.HEAT_CH4).toBeCloseTo(15.4, 1); expect(F.HEAT_H2).toBeCloseTo(39.4, 1);
  });
  it("3: three spreads are positive, two jumped in 2022, and toluene to benzene is negative whatever the recipe", () => {
    for (const id of ["aniline", "pvc", "ammonia"] as const) for (const y of F.link(id).years) expect(F.spread(id, y)).toBeGreaterThan(0);
    for (const id of ["aniline", "ammonia"] as const) expect(F.spread(id, 2022)).toBeGreaterThan(1.8 * F.spread(id, 2021));
    for (const y of F.link("benzene").years) { expect(F.spread("benzene", y)).toBeLessThan(0); expect(F.uv("benzene", y) - F.FLOOR.toluene * F.uv("toluene", y)).toBeLessThan(0); }
    for (const l of F.LINKS) for (const y of l.years) for (const p of l.uses) expect(F.unitValue(p, y), `${p} ${y}`).not.toBeNull();
  });
});

describe("the pair", () => {
  it("4: every point lies above its line, even at the bottom of its band; the cell uses more than the reversible one", () => {
    for (const y of F.PAIR_YEARS) expect(F.unitValue("chlorine", y)!.low + F.R_CAUSTIC * F.unitValue("caustic", y)!.low).toBeGreaterThan(F.powerBill(y));
    expect(F.REVERSIBLE).toBeCloseTo(1.653, 3); expect(F.CELL_POWER.low).toBeGreaterThan(F.REVERSIBLE);
    expect(F.uv("chlorine", 2022)).toBeGreaterThan(F.uv("chlorine", 2021)); expect(F.uv("caustic", 2022)).toBeGreaterThan(F.uv("caustic", 2021)); expect(F.electricity(2022)).toBeGreaterThan(F.electricity(2021));
  });
  it("5: in 2024 chlorine does not pay the current anywhere in its band; in 2019 it does at its value", () => {
    expect(F.unitValue("chlorine", 2024)!.high).toBeLessThan(F.powerBill(2024)); expect(F.pairLeft(2019, 0)).toBeGreaterThan(0); expect(F.pairLeft(2024, 0, true)).toBeLessThan(0);
    expect(Math.round(F.breakEven(2022) / 10) * 10).toBe(130); expect(step(5)).toContain("about 130 EUR a tonne"); expect(F.pairLeft(2024, F.breakEven(2024))).toBeCloseTo(0, 9);
    expect(F.pairLeft(2022, 101) - F.pairLeft(2022, 100)).toBeCloseTo(F.R_CAUSTIC, 9); expect(F.CRACKER.naphthaLow / F.CRACKER.ethane).toBeGreaterThan(40);
  });
});

describe("the park", () => {
  it("6: direct exchange leaves nothing of the drawn steam, and about a fifth is the most that can be left", () => {
    expect(F.ANILINE.feed_kW).toBeGreaterThan(F.ANILINE.effluent_kW); expect(F.INSIDE.most / F.ANILINE.effluent_kW).toBeGreaterThan(0.18); expect(F.INSIDE.most / F.ANILINE.effluent_kW).toBeLessThan(0.24);
    expect(F.INSIDE.hot).toBeLessThan(F.ANILINE.effluent_kW); expect(F.ACETONE.steam_kW).toBeLessThan(F.INSIDE.most);
    const mw = data(html(createElement(InsideFigure)), "data-mw"); expect(mw[2]! + mw[3]! + mw[4]!).toBeCloseTo(F.INSIDE.hot / 1000, 6);
  });
  it("6: the hydrogen link is small, worth more as feed than as fuel, and the lost acetone is worth more than both links", () => {
    expect(F.H2_HEADER.share).toBeLessThan(0.1); expect(F.PARK.fuelValue).toBeLessThan(F.H2_COST); expect(F.PARK.lostAcetone).toBeGreaterThan(F.PARK.steam + F.PARK.hydrogen);
    const p = page.slice(page.indexOf("Now across the fence.")), par = p.slice(0, p.indexOf("</p>")); expect(par).toMatch(/million EUR/); expect(par).toMatch(/exist because hot oil heats the feed/);
  });
});

describe("what travels and where to build", () => {
  it("7: liquids trade at least twenty times more than chlorine and hydrogen; ammonia forty times chlorine at the same boiling point", () => {
    const most = Math.max(F.tradeShare("chlorine"), F.tradeShare("hydrogen")); for (const c of F.CARGOES) if (c.T > 298) expect(F.tradeShare(c.id), c.name).toBeGreaterThan(20 * most);
    expect(Math.abs(F.boils("ammonia")! - F.boils("chlorine")!)).toBeLessThan(1); const r = F.tradeShare("ammonia") / F.tradeShare("chlorine"); expect(r).toBeGreaterThan(35); expect(r).toBeLessThan(50);
    expect(data(html(createElement(CargoFigure)), "data-share").length).toBe(F.CARGOES.length); expect(F.FREIGHT / F.uv("sulfuricAcid", 2024)).toBeCloseTo(0.5, 1); expect(F.tradeShare("urea")).toBeGreaterThan(100);
    for (const p of ["chlorine", "hydrogen", "vinylChloride"] as const) expect(F.soldShare(p)).toBeLessThan(50);
  });
  it("8: the caustic buyer outweighs the cheap electricity; the freight limit is a break-even", () => {
    const l = (id: string): number => F.place(id).left; expect(l("home") - l("homeAlone")).toBeGreaterThan(5 * (l("away") - l("home"))); expect(l("away")).toBeGreaterThan(l("home")); expect(l("homeAlone")).toBeLessThan(0);
    expect(F.CELL_POWER.median * F.SAVING - F.FREIGHT_LIMIT * F.TO_EDC).toBeCloseTo(0, 9); expect(l("away") - l("home")).toBeGreaterThan(65); expect(l("away") - l("home")).toBeLessThan(80);
    const h = html(createElement(PlacesFigure)); expect(data(h, "data-left")).toEqual(F.PLACES.map((p) => l(p.id)));
  });
});

describe("the page", () => {
  it("eight sections with one example each, four problems, seven questions with four options", () => {
    expect(NETWORK_STEPS.length).toBe(8); expect([...page.matchAll(/Example (\d)\./g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(4); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(NETWORK_QUIZ.length).toBe(7); for (const q of NETWORK_QUIZ) expect(new Set(q.options).size).toBe(4);
  });
  it("a unit value is said not to be a price, a freight is said to be synthetic, the electricity to be one group's mean", () => {
    expect(step(2)).toMatch(/what was sold divided by how much/); expect(NETWORK_LIMITS[0]!.title).toBe("Unit values are not prices"); expect(step(5)).toMatch(/a plant with a long contract pays another price/);
    for (const m of page.matchAll(/reight of (dichloroethane )?40 EUR[^.<]*/g)) expect(page.slice(m.index - 40, m.index + m[0].length + 60)).toMatch(/synthetic/);
    expect(step(7)).toMatch(/40 EUR a tonne \(synthetic/);
  });
  it("the typed numbers of the opening are the cell's", () => { expect(NETWORK_OPENING).toContain(`${F.f(F.R_CAUSTIC, 2)} t of caustic soda and ${F.f(1000 * F.R_H2, 0)} kg`); expect(step(1)).toContain(`${F.f(F.RECIPE.aniline.nitrobenzene, 2)} t of nitrobenzene and ${F.f(1000 * F.RECIPE.aniline.hydrogen, 0)} kg`); });
  it("both controls draw at their two ends", () => {
    for (const v of [F.GAS_KNOB.min, F.GAS_KNOB.max]) expect(data(html(createElement(WalkFigure, { price: v })), "data-at")).toEqual([v, v]);
    for (const v of [F.CAUSTIC_KNOB.min, F.CAUSTIC_KNOB.max]) for (const burned of [false, true]) expect(data(html(createElement(CausticFigure, { price: v, burned })), "data-at")[0]).toBeCloseTo(F.pairLeft(2024, v, burned), 9);
  });
});
