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
  electrolyteSolubility.test -- the measured solubilities of gypsum and halite
  beside two models (BACKLOG C1060).  Holds what the two chapters say in words
  against the recorded table.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import * as F from "../src/ui/methods/electrolyteSolubilityFacts.js";
import { BrineFigure, TemperatureFigure } from "../src/ui/methods/ElectrolyteSolubilityFigures.js";

const at = (solid: F.Solid, tc: number, m: F.Model): number => F.deviation(F.rowAt(solid, tc), m);

describe("gypsum at 25 °C in water", () => {
  it("two sets agree with the handbook within 1 % and their constants do not agree", () => {
    for (const m of ["pitzer", "set"] as const) expect(Math.abs(at("gypsum", 25, m))).toBeLessThan(1);
    expect(F.CONSTANT_RATIO).toBeGreaterThan(1.5);
    expect(F.off(F.CROSSED.setConstant, F.WATER_25.measured)).toBeGreaterThan(20);
    expect(F.off(F.CROSSED.pitzerConstant, F.WATER_25.measured)).toBeLessThan(-15);
  });
  it("a solubility is the root of its constant over its coefficient", () => {
    for (const m of ["pitzer", "set"] as const)
      expect(F.solubilityOf(F.WATER_25[m].logK, F.WATER_25[m].gamma) / F.WATER_25[m].s).toBeCloseTo(1, 3);
  });
});

describe("gypsum in NaCl at 35 °C against Zen (1965)", () => {
  it("the Pitzer set lies on both sides of the points and Leal2025 above every one", () => {
    expect([F.ZEN_COUNT, F.SALTY_COUNT]).toEqual([48, 14]);
    expect(F.saltSpread("pitzer")).toBeLessThan(10);
    expect(Math.abs(F.saltMean("pitzer"))).toBeLessThan(5);
    expect(F.SALT_RANGE.low).toBeGreaterThan(0);
    expect(F.saltMean("set")).toBeGreaterThan(40);
    expect(F.BRINE_END.davies).toBeLessThan(F.BRINE_END.pitzer / 3);
  });
  it("the runs in pure water spread over about a quarter of their value", () => {
    const { n, low, high } = F.ZEN_WATER;
    expect(n).toBe(6);
    expect(2 * (high - low) / (high + low)).toBeCloseTo(0.24, 1);
  });
});

describe("gypsum and halite against temperature", () => {
  it("both models start within 1 % and only the set follows to the hot end", () => {
    for (const solid of ["gypsum", "halite"] as const) {
      for (const m of ["pitzer", "set"] as const) {
        expect(Math.abs(at(solid, 25, m))).toBeLessThan(1);
        const x = F.split(solid, m);
        expect(x.root * x.coefficient / x.both, `${solid} ${m}`).toBeCloseTo(1, 2);
      }
      expect(Math.abs(at(solid, 100, "set"))).toBeLessThan(Math.abs(at(solid, 100, "pitzer")) / 2);
    }
    expect(at("gypsum", 100, "pitzer")).toBeLessThan(-15);
    expect(at("halite", 100, "pitzer")).toBeGreaterThan(5);
    expect(F.measuredRatio("halite")).toBeCloseTo(1.07, 2);
  });
  it("the largest solubility of gypsum is measured where the set puts it, above the maximum of the constant", () => {
    const top = F.SOLIDS.gypsum.rows.reduce((a, b) => (b.measured > a.measured ? b : a));
    expect(Math.round(F.celsius(top.T))).toBe(F.topC("gypsum", "set", "s"));
    expect(F.topC("gypsum", "set", "logK")).toBeLessThan(F.topC("gypsum", "set", "s"));
    expect(Math.abs(F.zeroHeatC("gypsum") - F.topC("gypsum", "set", "logK"))).toBeLessThan(5);
  });
});

it("the figures draw every measured point", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(BrineFigure), createElement(TemperatureFigure)));
  expect(html.match(/data-measured/g)!.length).toBe(F.ZEN_COUNT + F.SOLIDS.gypsum.rows.length + F.SOLIDS.halite.rows.length);
  expect(html).not.toContain("NaN");
});
