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
  diffusionFilms.test.ts -- the chapter `diffusion-and-films` (BACKLOG C1062).

  THE DEFECTS THIS WOULD CATCH: a word of the text (which estimate is far off,
  which pairs drop at 175 degC, which law carries which exponent, which solute
  has the thinnest film) that a new recording contradicts; a correlation worked
  by hand on the page that does not land on the recorded run; a control that
  shows another number than its figure; a figure that lost a pair.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/diffusionFilmsFacts.js";
import { CloudFigure, GasFigure, HeldFigure, LiquidFigure, MixtureFigure, PicturesFigure, PressureFigure, ReachFigure, ScaleFigure } from "../src/ui/methods/DiffusionFilmsFigures.js";
import { DIFFUSION_LIMITS, DIFFUSION_OPENING, DIFFUSION_QUIZ, DIFFUSION_STEPS } from "../src/ui/methods/diffusionFilmsLesson.js";
import { DiffusionFilmsTool } from "../src/ui/methods/DiffusionFilmsTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(DiffusionFilmsTool)), plain = page.replace(/<[^>]+>/g, "");
const step = (n: number): string => DIFFUSION_STEPS.find((s) => s.n === n)!.body;
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel);
const T0 = 298.15;

describe("section 1: walk, distance, time", () => {
  it("the mean square is the number of steps, for the four rows and beyond", () => { for (const n of [1, 2, 3, 4, 9]) expect(F.meanSquare(n)).toBeCloseTo(n, 12); expect(F.walks(4)).toEqual([[-4, 1], [-2, 4], [0, 6], [2, 4], [4, 1]]); });
  it("the cloud: middle at the start, the red lines at the square root of the steps, every walk counted", () => {
    expect([...F.CLOUD_STEPS]).toEqual([1, 4, 16, 100]); for (const n of F.CLOUD_STEPS) {
      const c = F.cloud(n), h = html(createElement(CloudFigure, { n })); expect(Math.abs(c.mean)).toBeLessThan(1e-9); near(c.rms, Math.sqrt(n), 1e-9); near(c.at.reduce((s, [, p]) => s + p, 0), 100, 1e-9);
      expect(h).not.toMatch(/NaN|undefined/); expect((h.match(/data-rms=/g) ?? []).length).toBe(2); near([...h.matchAll(/data-share="([\d.e-]+)"/g)].reduce((s, m) => s + Number(m[1]), 0), 100, 2e-3);
    }
    expect(step(1)).toContain("the square of the distance grows in proportion to time");
  });
  it("1 mm: a small part of a second in air, twelve minutes in water, three times that in the pores", () => {
    expect(F.timeOver(1e-3, F.D_GAS)).toBeLessThan(0.1); expect(F.timeOver(1e-3, F.D_LIQUID) / 60).toBeCloseTo(12, 0);
    near(F.timeOver(1e-3, F.D_PORE) / F.timeOver(1e-3, F.D_LIQUID), 3, 1e-9); expect(step(1)).toContain("three times as long");
  });
  it("the opening: after an hour a drop of dye has spread by about a millimeter", () => { expect(F.reach(F.CELL.ions.dye.D, 3600)).toBeLessThan(2e-3); expect(DIFFUSION_OPENING).toContain("still a drop an hour later"); });
  it("lengths and times carry a unit a reader would choose", () => {
    expect([1.5e-7, 1.2e-5, 1e-3, 9.96e-4, 0.05, 28].map((v) => F.length(v))).toEqual(["150 nm", "12 µm", "1 mm", "1 mm", "5 cm", "28 m"]);
    expect([0.04, 60, 714, 3 * 3600, 86400 * 3.2, 30 * F.YEAR].map(F.duration)).toEqual(["0.04 s", "60 s", "12 min", "3 h", "3.2 days", "30 years"]);
  });
});

describe("sections 2 and 3: gases", () => {
  it("Fuller worked by hand lands on every recorded pair, temperature and pressure", () => {
    const rec: Record<string, { M: number; volume: number }> = F.RECORDS, law = (p: string, T: number, P: number): number => {
      const [a, b] = p.split("-").map((k) => rec[k]!) as [{ M: number; volume: number }, { M: number; volume: number }];
      return (1.43e-7 * T ** 1.75) / ((P / 1e5) * Math.sqrt(F.meanMass(a.M, b.M)) * (Math.cbrt(a.volume) + Math.cbrt(b.volume)) ** 2);
    };
    for (const p of F.PAIRS) { F.GAS.T.forEach((T, i) => near(F.GAS.pairs[p].D[i]!, law(p, T, 101325), 1e-3)); F.GAS.P.forEach((P, i) => near(F.GAS.pairs[p].Dp[i]!, law(p, T0, P), 1e-3)); }
  });
  it("hydrogen leads, toluene is last, a factor of eleven against forty-six in the molar masses", () => {
    const D = F.PAIRS.map((p) => F.gasD(p)), hi = Math.max(...D), lo = Math.min(...D); expect(F.gasD("water-H2")).toBe(hi); expect(F.gasD("toluene-air")).toBe(lo);
    expect((hi / lo).toFixed(0)).toBe("11"); expect((F.RECORDS.toluene.M / F.RECORDS.H2.M).toFixed(0)).toBe("46"); expect(step(2)).toContain("a factor of eleven"); expect(step(2)).toContain("forty-six");
  });
  it("speed and free path: some hundreds of meters per second, a ten-thousandth of a millimeter, a few millimeters in a second", () => {
    const v = F.meanSpeed(T0, F.RECORDS.N2.M); expect(v).toBeGreaterThan(400); expect(v).toBeLessThan(500); near(F.freePathFromD(F.gasD("O2-N2"), v), 1e-7, 0.4); near(F.reach(F.gasD("O2-N2"), 1), 4.5e-3, 0.1);
  });
  it("c D is the same at every recorded pressure", () => { const v = F.GAS.P.map((P) => F.density(P) * F.gasDp("water-air", P)); for (const q of v) near(q, v[0]!, 1e-3); });
  it("30 % of vapor through still air: 19 % above the dilute formula, by the logarithm", () => {
    near(F.stagnantFactor(0.3), Math.log(1 / 0.7) / 0.3, 1e-12); near(F.stagnantFactor(1e-6), 1, 1e-5); expect(plain).toContain("= 3.65 × 10⁻¹ mol/(m² s), 19 % more"); expect(plain).toContain("At 1 bar the flux is 1.023 × 10⁻³ × 0.03/10⁻³ = 3.07 × 10⁻²");
  });
});

describe("section 4: liquids", () => {
  it("D µ / T is one number for each solute", () => { for (const s of F.SOLUTES) { const q = F.LIQ.T.map((t, i) => (F.LIQ.inWater[s][i]! * F.LIQ.mu[i]!) / t); for (const v of q) near(v, q[0]!, 1e-3); } });
  it("five solutes within a factor of two; more than five times from 5 to 80 °C, most of it viscosity", () => {
    expect(F.liqD("methanol") / F.liqD("toluene")).toBeLessThan(2); expect(F.liqD("methanol", 353.15) / F.liqD("methanol", 278.15)).toBeGreaterThan(5); expect(F.muWater(278.15) / F.muWater(353.15)).toBeGreaterThan(4);
  });
  it("the spheres are a few tenths of a nanometer across", () => { for (const s of ["methanol", "toluene"] as const) { const d = 2e9 * F.sphereRadius(F.liqD(s), T0, F.muWater()); expect(d).toBeGreaterThan(0.2); expect(d).toBeLessThan(0.6); } });
  it("the two refusals are the engine's words", () => { expect(F.STOPS.water).toContain("water is the solute"); expect(F.STOPS.CO2).toContain("normal boiling point"); });
});

describe("section 5: held to measurements", () => {
  const room = F.HELD.map((p) => F.heldAt(p, 298.15));
  it("the recommended values follow from the constants of Marrero and Mason: water in air 1.87e-10 T^2.072 at 1 atm", () => {
    near(F.RECOMMENDED["298.15"]["water-air"].D, 1.87e-10 * T0 ** 2.072, 2e-3); near(F.RECOMMENDED["448.15"]["water-air"].D, 1.87e-10 * 448.15 ** 2.072, 2e-3); expect(step(5)).toContain("the power 2.07");
  });
  it("nine pairs within 6 % at 25 °C, four of them inside the bar", () => {
    expect(F.HELD.length).toBe(9); expect(Math.max(...room.map(Math.abs))).toBeLessThan(6); expect(F.HELD.filter((p, i) => Math.abs(room[i]!) <= F.RECOMMENDED["298.15"][p].band).length).toBe(4); expect(step(5)).toContain("four of them inside the bar");
  });
  it("at 175 °C the pairs with carbon dioxide and with water are the three lowest, 7 to 12 % below", () => {
    const hot = F.HELD.map((p) => [p, F.heldAt(p, 448.15)] as const).sort((a, b) => a[1] - b[1]); expect(hot.slice(0, 3).map((q) => q[0]).sort()).toEqual(["CO2-N2", "CO2-air", "water-air"]);
    for (const q of hot.slice(0, 3)) { expect(q[1]).toBeLessThan(-6.9); expect(q[1]).toBeGreaterThan(-12.5); } expect(hot[3]![1]).toBeGreaterThan(-6);
  });
  it("liquids: +6 %, +21 % and +161 %, the last one out of scope", () => {
    expect(F.MEASURED.map((m) => F.deviation(m.estimate, m.measured).toFixed(0))).toEqual(["6", "21", "161"]); expect(F.MEASURED.map((m) => m.inScope)).toEqual([true, true, false]); for (const w of ["6 % and 21 %", "161 %"]) expect(step(5)).toContain(w);
  });
});

describe("section 6: mixtures", () => {
  it("four rules, three curves, at most 11 % apart", () => {
    const r = F.MIX.rules; expect(r.LefflerCullinan).toEqual(r.Vignes); let worst = 0;
    F.MIX.x.forEach((_, i) => { const v = [r.Vignes[i]!, r.CaldwellBabb[i]!, r.AndersonBabb[i]!]; worst = Math.max(worst, Math.max(...v) / Math.min(...v) - 1); }); expect((100 * worst).toFixed(0)).toBe("11");
  });
  it("Vignes by hand", () => { F.MIX.x.forEach((x, i) => near(F.MIX.rules.Vignes[i]!, F.MIX.ends[0]! ** (1 - x) * F.MIX.ends[1]! ** x, 1e-3)); });
  it("one of the four numbers of the ternary is negative, measured and computed", () => { for (const q of [F.MIX.ternary.measured, F.MIX.ternary.engine]) expect(q.filter((v) => v < 0).length).toBe(1); });
});

describe("sections 7 to 9: films, pictures, wall", () => {
  const thick = (id: string): number => F.THICKNESSES.find((q) => q.id === id)!.d;
  it("liquid films near ten micrometers, gas films a fraction of a millimeter, all crossed in hundredths of a second", () => {
    for (const id of ["ring-liquid", "sheet-liquid"]) { expect(thick(id)).toBeGreaterThan(5e-6); expect(thick(id)).toBeLessThan(15e-6); expect(F.timeOver(thick(id), 2e-9)).toBeLessThan(0.1); }
    for (const id of ["ring-gas", "sheet-gas"]) { expect(thick(id)).toBeGreaterThan(1e-4); expect(thick(id)).toBeLessThan(1e-3); expect(F.timeOver(thick(id), 2e-5)).toBeLessThan(0.1); }
  });
  it("one cell, three films, the slowest solute the thinnest; the section ends on it", () => {
    const D = F.IONS.map((i) => F.CELL.ions[i].D), d = F.IONS.map(F.cellFilm); expect([...D].sort((a, b) => a - b)).toEqual(D); expect([...d].sort((a, b) => a - b)).toEqual(d); expect(d.map((v) => (v * 1e6).toFixed(0))).toEqual(["24", "37", "43"]);
    expect(step(7).trimEnd().endsWith("It is a way of writing \\(k\\).")).toBe(true);
  });
  it("the exponents the laws carry", () => {
    const M = F.FILMS.Mellapak, S = F.FILMS.SuperRing; for (const p of [M, S]) { near(F.exponentOf(p.DL, p.kL), 1 / 2, 0.01); near(F.exponentOf(p.DG, p.kG), 2 / 3, 0.01); }
    near(F.exponentOf(F.IONS.map((i) => F.CELL.ions[i].D), F.IONS.map((i) => F.CELL.ions[i].k)), 2 / 3, 0.01); expect(step(8)).toContain("Nothing has been measured here");
  });
  it("the wall: the film picture stays above what the simulator finds", () => {
    const j = F.CELL.flux / F.CELL.ions.dye.k, plainWall = F.wallConcentration(4, 0.06, F.CELL.flux, F.CELL.ions.dye.k), engine = 4 * (1 + F.CELL.gammaDye); near(engine, 6.016, 1e-3); expect(plainWall).toBeGreaterThan(engine); near(plainWall, 0.06 + 3.94 * Math.exp(j), 1e-12); expect(plain).toContain("0.06 + (4 − 0.06) × 1.95 = 7.7 mol/m³"); expect(plain).toContain("With nothing passing it would be 7.8.  The simulator finds 6.0");
    expect(DIFFUSION_STEPS.find((s) => s.n === 9)!.formula).toContain("c_\\mathrm{p}");
  });
});

describe("the page", () => {
  it("every figure draws its rows and no label is broken", () => {
    expect((html(createElement(GasFigure)).match(/data-pair=/g) ?? []).length).toBe(F.PAIRS.length); expect((html(createElement(HeldFigure)).match(/data-band=/g) ?? []).length).toBe(9);
    expect((html(createElement(HeldFigure)).match(/data-outside=/g) ?? []).length).toBe(1); expect((html(createElement(MixtureFigure)).match(/data-rule=/g) ?? []).length).toBe(3);
    expect((html(createElement(ScaleFigure)).match(/data-film=/g) ?? []).length).toBe(7); expect((html(createElement(PressureFigure)).match(/data-line=/g) ?? []).length).toBe(3);
    expect((html(createElement(LiquidFigure)).match(/<circle/g) ?? []).length).toBe(40); for (const t of F.TIMES) expect(html(createElement(ReachFigure, { t: t.t }))).not.toContain("NaN");
    for (const p of F.PICTURES) expect(html(createElement(PicturesFigure, { picture: p.id }))).toContain(`data-slope="${p.id}" data-on=""`);
  });
  it("ten examples, five problems, a quiz of seven, and no broken number", () => {
    expect((plain.match(/Example \d+\. /g) ?? []).length).toBeGreaterThanOrEqual(10); expect((page.match(/data-problem=/g) ?? []).length).toBe(5); expect(DIFFUSION_QUIZ.length).toBe(7); expect(DIFFUSION_LIMITS.length).toBeGreaterThan(3); expect(plain).not.toMatch(/NaN|undefined|Infinity|\[object/);
  });
  it("the numbers worked on the page land on the recorded ones", () => {
    expect(plain).toContain("The recorded run gives 2.50 × 10⁻⁵"); expect(plain).toContain("= 1.80 × 10⁻⁹ m²/s.  The recorded run gives 1.80 × 10⁻⁹");
    expect(plain).toContain("The film is 2 × 10⁻⁹/(1.742 × 10⁻⁴) = 11.5 µm"); expect(plain).toContain("contact time 4 D/(π k²) = 0.084 s");
  });
});
