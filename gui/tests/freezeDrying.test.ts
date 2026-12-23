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
  freezeDrying -- the chapter `freeze-drying` (BACKLOG C1034).  Defects it would
  catch: a second formula for the choked flow; a duct whose flow still answers
  the condenser below the critical pressure; pressures out of order along the
  machine; a layer of gas that helps the condensation; a quiz key that no longer
  follows from the numbers; the sublimation line away from the ice law by more
  than the page states.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import {
  CHAMBER, COIL, CRITICAL, DUCT_KNOB, GAS_PER_WATER, ICE_ROWS, ICE_VOLUME, K_STEAM, PRODUCT, SOURCE, TRIPLE, areaServed, diameterNeeded, ductArea, flowAt,
  iceNear, layer, maxFlow, pressureNeeded, pumpLoad, specificVolume, withAir,
} from "../src/ui/methods/freezeDryingFacts.js";
import { FD_QUIZ } from "../src/ui/methods/freezeDryingQuiz.js";
import FreezeDryingTool from "../src/ui/methods/FreezeDryingTool.js";
import { chokedMassFlow, nozzleState } from "../src/ui/methods/lavalNozzle.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const close = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel);

describe("ice", () => {
  it("the recorded line is one Clapeyron line through the triple point, within 1 % of the ice law", () => {
    const slope = (r: { T: number; P: number }): number => Math.log(TRIPLE.P / r.P) / (1 / r.T - 1 / TRIPLE.T);
    for (const r of ICE_ROWS.slice(0, -1)) { close(slope(r), slope(ICE_ROWS[0]!), 1e-4); close(r.P, r.P_law, 0.01); }
  });
  it("the pressures fall from the product to the coils", () => {
    const p = [PRODUCT.P, CHAMBER, SOURCE.condenser, COIL.P];
    expect([...p].sort((a, b) => b - a)).toEqual(p);
    expect(Math.abs(PRODUCT.T - 239)).toBeLessThan(1);
  });
});

describe("volumes", () => {
  it("ice has the density of its record and the vapor obeys the gas law", () => {
    close(1 / ICE_VOLUME, 916.7, 1e-3);
    close(specificVolume(PRODUCT.T, CHAMBER) * CHAMBER * 0.018015 / PRODUCT.T, 8.314462618, 1e-12);
  });
  it("the pump takes a small part of the volume and almost none of the water", () => {
    const p = pumpLoad();
    expect(p.volume / specificVolume(PRODUCT.T, CHAMBER)).toBeLessThan(0.01);
    expect(p.water).toBeLessThan(1e-3);
    close(GAS_PER_WATER, 0.0032, 1e-12);
  });
});

describe("duct", () => {
  const D = DUCT_KNOB.def;
  it("uses the choked flow of the nozzle chapter and agrees with its state at every condenser pressure", () => {
    close(maxFlow(CHAMBER, D), chokedMassFlow(K_STEAM, CHAMBER, PRODUCT.T, 18.015, ductArea(D)), 1e-12);
    for (const r of [0.1, 0.4, 0.6, 0.8, 0.95]) close(flowAt(r * CHAMBER, CHAMBER, D), maxFlow(CHAMBER, D) * nozzleState(1, K_STEAM, r).flow, 1e-9);
  });
  it("the two coil temperatures of the text give one flow, and both are below the critical pressure", () => {
    const a = iceNear(-51);
    expect(a.P).toBeLessThan(CRITICAL * CHAMBER);
    expect(flowAt(a.P, CHAMBER, D)).toBe(flowAt(COIL.P, CHAMBER, D));
  });
  it("area, pressure and diameter are one relation", () => {
    close(areaServed(maxFlow(pressureNeeded(SOURCE.area, D), D)), SOURCE.area, 1e-12);
    close(areaServed(maxFlow(CHAMBER, diameterNeeded(SOURCE.area, CHAMBER))), SOURCE.area, 1e-12);
    // the published dryer: 54 m2 at 1 kg/(h m2) is the 0.015 kg/s its authors print
    close(SOURCE.area * SOURCE.rate / 3600, 0.015, 1e-9);
  });
});

describe("gas in the way", () => {
  it("in the duct the total mass flow rises and the water falls, as in the read source", () => {
    const w = [0, 0.05, 0.1, 0.2].map((x) => withAir(x));
    for (let i = 1; i < w.length; i++) { expect(w[i]!.total).toBeGreaterThan(w[i - 1]!.total); expect(w[i]!.water).toBeLessThan(w[i - 1]!.water); }
    expect(w[0]!.total).toBe(1);
  });
  it("more gas outside the layer means less vapor through it, none when the vapor outside is at equilibrium", () => {
    expect(layer(0.01).log).toBeGreaterThan(layer(0.05).log);
    expect(layer(1 - COIL.P / SOURCE.condenser).log).toBeCloseTo(0, 12);
  });
});

describe("quiz and page", () => {
  const key = (id: string): string => { const q = FD_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
  it("the keys follow from the numbers and the options differ", () => {
    close(parseFloat(key("fd-volume").replace(/\s/g, "")), 8.314462618 * PRODUCT.T / (0.018015 * CHAMBER), 5e-3);
    close(parseFloat(key("fd-area")), areaServed(maxFlow(CHAMBER / 2, DUCT_KNOB.def)), 5e-3);
    expect(key("fd-who")).toMatch(/coils/); expect(key("fd-choked")).toMatch(/stays/); expect(key("fd-rise")).toMatch(/leaks/); expect(key("fd-air")).toMatch(/^it falls/);
    for (const q of FD_QUIZ) expect(new Set(q.options).size, q.id).toBe(q.options.length);
  });
  it("draws its six figures and seven examples", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(FreezeDryingTool)));
    for (const f of ["machine", "volumes", "flow", "area", "layer", "rise"]) expect(html, f).toContain(`data-figure="${f}"`);
    for (let i = 1; i <= 7; i++) expect(html).toContain(`Example ${i}. `);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(METHOD_TOOLS.find((t) => t.id === "freeze-drying")!.status).toBe("live");
  });
});
