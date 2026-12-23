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
  isopiestic-method -- the chapter `isopiestic-method` (BACKLOG C1046).
  Defects it would catch: a digit of Stokes's weighings lost in transcription
  (the ratio no longer gives the printed osmotic coefficient); a dish whose
  water activity differs from its neighbour's; water created between the
  dishes; a Gibbs-Duhem integral with the wrong lower end; a case that moved
  away from the number shown; a quiz key that no longer follows.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import {
  AW_RESIDUAL, BELOW, DISHES, FIRST_ISOPIESTIC, FIT, FPD_AAD, GD, LINE, NU, SALTS, SIGNAL, START_KNOB, STOKES, STOKES_WORST, cellStep, gdAt, phiFromRatio, signalAt, stokesAt, waterActivity,
} from "../src/ui/methods/isopiesticFacts.js";
import { FIGURE_IDS } from "../src/ui/methods/isopiesticFigures.js";
import { ISOP_ENGINE_SOURCES } from "../src/ui/methods/isopiesticLesson.js";
import { ISOP_QUIZ } from "../src/ui/methods/isopiesticQuiz.js";
import IsopiesticMethodTool from "../src/ui/methods/IsopiesticMethodTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(tol);
const golden = (c: string, key: string): number => Number(new RegExp(`${key}\\s+(-?[0-9.eE+-]+)`).exec(readFileSync(join(ROOT, "tutorials/props/electrolyte", c, "expected"), "utf8"))![1]);

describe("isopiestic equilibrium", () => {
  it("every dish of a row has the water activity of the row, from its own molality and osmotic coefficient", () => {
    expect(AW_RESIDUAL).toBeLessThan(1e-7);
    for (const r of LINE) for (const s of SALTS) near(waterActivity(NU[s.id], r[s.id].m, r[s.id].phi), r.aw, 2e-6);
  });
  it("the ratio of molalities gives the engine's osmotic coefficient (an identity)", () => {
    for (const r of LINE) for (const s of ["KCl", "CaCl2"] as const) near(phiFromRatio({ nu: 2, m: r.NaCl.m, phi: r.NaCl.phi }, NU[s], r[s].m) / r[s].phi, 1, 1e-5);
  });
  it("the three dishes keep their water and their salt, and every step of the control has a row", () => {
    for (const d of DISHES) {
      near(SALTS.reduce((t, s) => t + d.water[s.id], 0), 3, 2e-5);
      for (const s of SALTS) near(d.water[s.id] * d.m[s.id], d.start, 2e-5);
      expect(d.water.CaCl2).toBeGreaterThan(1); expect(d.water.KCl).toBeLessThan(d.water.NaCl); expect(d.m.KCl).toBeLessThanOrEqual(4.8);
    }
    for (let m = START_KNOB.min; m <= START_KNOB.max; m += START_KNOB.step!) expect(DISHES.map((d) => d.start)).toContain(m);
  });
});

describe("Stokes against the engine", () => {
  it("the transcribed molalities give the osmotic coefficients printed beside them", () => {
    expect(STOKES.length).toBe(29);
    for (const r of STOKES) near(phiFromRatio({ nu: 2, m: r.mRef, phi: r.phiRef }, 3, r.m) / r.phi, 1, 1e-3);
  });
  it("the engine places CaCl2 within 0.7 % of each weighed molality", () => expect(STOKES_WORST).toBeLessThan(0.0071));
});

describe("Gibbs-Duhem", () => {
  it("the integral returns the engine's coefficient, and the measured one within 0.2 % up to 5 mol/kg", () => {
    expect(GD.residual).toBeLessThan(1e-6);
    for (const r of GD.rows) { near(r.gammaGD, r.gamma, 2e-6); if (r.m <= 5) near(r.gamma / r.gammaMeasured, 1, 2e-3); }
  });
  it("the integrand starts at the limiting slope of a 1-1 salt, and half of the integral at 1 mol/kg lies below the first isopiestic datum", () => {
    near(GD.limit, -2 * 0.3915, 5e-3); expect(FIRST_ISOPIESTIC).toBe(0.1); near(BELOW.part / gdAt(1).integral, 0.5, 0.05);
  });
});

describe("the other routes", () => {
  it("the freezing points and the fit are the goldens of their cases", () => {
    near(signalAt(2).depression!, golden("fpd01_nacl_freezing", "depression_lastM_K"), 1e-5); near(FPD_AAD, golden("fpd01_nacl_freezing", "theta_AAD_pct"), 1e-5);
    near(FIT.fitted.beta0, golden("electrolyteFit01_nacl", "param_beta0"), 1e-6); near(FIT.fitted.Cphi, golden("electrolyteFit01_nacl", "param_Cphi"), 1e-7);
  });
  it("the vapor signal fades with the salt and the cell's does not", () => {
    for (let i = 1; i < SIGNAL.length; i++) expect(SIGNAL[i]!.pascal).toBeGreaterThan(SIGNAL[i - 1]!.pascal);
    near(1000 * cellStep(0.01, 0.1), -51.386 * Math.log(10 * 0.777646 / 0.902396), 0.01); expect(1000 * cellStep(0.02, 0.05)).toBeLessThan(-40);
  });
});

describe("quiz and page", () => {
  const key = (id: string): string => { const q = ISOP_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
  it("the keys follow from the numbers and the options differ", () => {
    near(Number(key("iso-phi")), stokesAt(1.963).phi, 0.005);
    near(Number(/([0-9]+) %/.exec(key("iso-lower-end"))![1]), 100 * (Math.exp(-gdAt(0.1).integral) - 1), 0.5);
    expect(key("iso-direction")).toMatch(/to the CaCl₂/); expect(key("iso-reference")).toMatch(/1 % too high/);
    for (const q of ISOP_QUIZ) expect(new Set(q.options).size, q.id).toBe(q.options.length);
  });
  it("reads its engine line where it says", () => {
    for (const s of ISOP_ENGINE_SOURCES) expect(readFileSync(join(ROOT, s.file), "utf8").split("\n")[s.line - 1]).toContain(s.contains);
  });
  it("draws its seven figures, seven examples and four problems", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(IsopiesticMethodTool)));
    for (const f of FIGURE_IDS) expect(html, f).toContain(`data-figure="${f}"`);
    for (let i = 1; i <= 7; i++) expect(html).toContain(`Example ${i}. `);
    expect(html.match(/data-problem=/g)!.length).toBe(4);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(METHOD_TOOLS.find((t) => t.id === "isopiestic-method")!.status).toBe("live");
  });
});
