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
  condensingThroughAir.test.ts -- the chapter `condensing-through-air`
  (BACKLOG C1062).

  THE DEFECTS THIS WOULD CATCH: a surface temperature at which the two fluxes do
  not agree; a word of the text (what 1 % of air costs, where the loss sits, what
  cancels, how well one film follows the measurements) that a new recording
  contradicts; a dew point worked on the page that does not land on the run; a
  control that shows another number than its figure; a figure that lost a curve.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/condensingThroughAirFacts.js";
import { BundleFigure, CostFigure, CrossingFigure, CurveFigure, FEEDS, MeasuredFigure, ProfileFigure, PureFigure, TwoFilmsFigure, VentFigure } from "../src/ui/methods/CondensingThroughAirFigures.js";
import { CONDENSING_LIMITS, CONDENSING_QUIZ, CONDENSING_STEPS } from "../src/ui/methods/condensingThroughAirLesson.js";
import { CondensingThroughAirTool } from "../src/ui/methods/CondensingThroughAirTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(CondensingThroughAirTool)), plain = page.replace(/<[^>]+>/g, "");
const step = (n: number): string => CONDENSING_STEPS.find((s) => s.n === n)!.body;
const count = (node: React.ReactElement, mark: string): number => (html(node).match(new RegExp(`${mark}=`, "g")) ?? []).length;
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel);
const lost = (p: F.PressureId, k: F.FilmId): number => 100 * (1 - F.cell(p, k, 0.01).ratio);

describe("section 1: pure steam", () => {
  it("three resistances give U, and U gives the recorded flux", () => { for (const p of [F.PURE.vacuum, F.PURE.bar]) { near(1 / (p.R.coolant + p.R.wall + p.R.film), p.U, 2e-3); near(p.U * (p.Tsat - p.Tc), p.q, 2e-3); } });
});

describe("section 2: the condensation curve", () => {
  it("the vapor pressure and a count of moles give every recorded share", () => {
    for (const p of ["vacuum", "bar"] as const) for (const q of FEEDS) F.CURVE[p].T.forEach((T, i) => {
      const s = F.CURVE[p].feeds[q.id].condensed[i]!; if (s > 0) expect(Math.abs(s - F.condensedAt(q.y, F.psat(T) / (F.CURVE[p].P - F.psat(T)))), `${p} ${q.id} ${T}`).toBeLessThan(5e-3);
    });
  });
  it("the first drop comes 0.2 K lower, the last hundredth more than ten kelvin lower", () => {
    const P = F.PURE.vacuum.P, Ts = F.PURE.vacuum.Tsat; expect((Ts - F.dewPoint(P, 0.01)).toFixed(1)).toBe("0.2"); expect(Ts - F.boilingAt((1 - F.airLeft(0.01, 0.99)) * P)).toBeGreaterThan(10); expect(step(2)).toContain("0.2 K below the pure steam"); expect(step(2)).toContain("more than ten kelvin");
  });
  it("the count of the text: 10 % after 90 moles, one to one after 98", () => { near(F.airLeft(0.01, 90 / 99), 0.1, 1e-9); near(F.airLeft(0.01, 98 / 99), 0.5, 1e-9); });
});

describe("sections 3 to 5: the balance", () => {
  it("at every recorded surface the tube takes what diffusion brings, within 0.1 kW/m²", () => {
    for (const p of ["vacuum", "bar"] as const) for (const k of F.FILMS) for (const c of F.cells(p, k)) {
      expect(Math.abs(F.taken(p, c.Ti) - F.brought(p, k, c.y, c.yi)), `${p} ${k} ${c.y}`).toBeLessThan(100); near(1 - F.psat(c.Ti) / F.PURE[p].P, c.yi, 5e-3); near(F.taken(p, c.Ti) / F.PURE[p].q, c.ratio, 3e-3); expect(c.Ti).toBeLessThan(c.Tdew);
    }
  });
  it("the drawn curves of diffusion pass through the recorded ones", () => { const l = F.BALANCE.vacuum.lines; for (const k of F.FILMS) l.T.forEach((T, i) => { if (l.supply[k][i]! > 100) near(F.brought("vacuum", k, 0.01, 1 - F.psat(T) / F.PURE.vacuum.P), l.supply[k][i]!, 0.02); }); });
  it("in a film of 1 mm the air grows six times and the dew point falls by a little more than 1 K", () => {
    const q = F.BALANCE.vacuum.profile; expect((q.y[10]! / q.y[0]!).toFixed(0)).toBe("6"); expect(q.Tdew[0]! - q.Tdew[10]!).toBeGreaterThan(1); expect(q.Tdew[0]! - q.Tdew[10]!).toBeLessThan(1.3);
  });
  it("1 % of air at 0.1 bar costs 1.4, 5, 37 and 78 %, and 23 % instead of 5 % at 1 bar", () => {
    expect(F.FILMS.map((k) => lost("vacuum", k).toFixed(k === "0.3" ? 1 : 0))).toEqual(["1.4", "5", "37", "78"]); expect(lost("bar", "1").toFixed(0)).toBe("23"); for (const w of ["1.4 %", "5 % behind 1 mm", "37 %", "78 %", "23 % instead of 5 %"]) expect(step(5)).toContain(w);
    for (const k of F.FILMS) expect(lost("bar", k)).toBeGreaterThan(lost("vacuum", k));
  });
  it("why: c D almost the same, nearly three times the heat", () => { near(F.cD("bar"), F.cD("vacuum"), 0.15); expect(F.PURE.bar.q / F.PURE.vacuum.q).toBeGreaterThan(2.6); expect(F.PURE.bar.q / F.PURE.vacuum.q).toBeLessThan(3); });
  it("more air or a thicker film never helps", () => { for (const p of ["vacuum", "bar"] as const) F.FILMS.forEach((k, j) => F.cells(p, k).forEach((c, i, all) => { if (i) expect(c.ratio).toBeLessThan(all[i - 1]!.ratio); if (j) expect(c.ratio).toBeLessThan(F.cells(p, F.FILMS[j - 1]!)[i]!.ratio); })); });
  it("the estimate of D: 2 % low and 7 % low; 10 % moves the flux by at most five points", () => {
    expect((-F.estimateOff("vacuum")).toFixed(0)).toBe("2"); expect((-F.estimateOff("bar")).toFixed(0)).toBe("7");
    for (const p of ["vacuum", "bar"] as const) for (const k of F.FILMS) { const s = F.BALANCE[p].spread[k], r = F.cell(p, k, 0.01).ratio; expect(r - s.low).toBeLessThan(0.0555); expect(s.high - r).toBeLessThan(0.0555); }
  });
  it("what is left out always helps, and by little", () => { for (const p of ["vacuum", "bar"] as const) { expect(F.refinedShift(p)).toBeLessThan(4.5); for (const k of F.FILMS) F.cells(p, k).forEach((c, i) => expect(F.BALANCE[p].refined[k][i]! - c.ratio).toBeGreaterThan(-5e-4)); } });
});

describe("section 6: the measured films", () => {
  it("each film gives its measured flux back", () => { for (const r of [...F.VESSEL, ...F.PLATE]) near((r.latent * r.cD * Math.log(r.yi / r.y)) / r.delta, r.q, 5e-3); });
  it("one film for each pressure returns the six coefficients within 7.3 %, though they fall fourfold", () => {
    expect((100 * F.vesselOff).toFixed(1)).toBe("7.3"); expect(F.VESSEL_2[0]!.h / F.VESSEL_2[2]!.h).toBeGreaterThan(4); expect([F.mm(F.FILM_2), F.mm(F.FILM_4)]).toEqual(["2.5", "1.7"]); expect(step(6)).toContain("2.5 mm"); expect(step(6)).toContain("1.7 mm"); expect(step(6)).toContain("by more than 7.3 %");
  });
  it("the plate: 6 mm at 1 m/s, 3 mm at 3 m/s", () => { expect(F.PLATE.map((r) => `${r.u}:${(1e3 * r.delta).toFixed(0)}`).sort()).toEqual(["1:6", "3:3"]); });
  it("the air fractions the text names", () => { const y = F.VESSEL.map((r) => Math.round(100 * r.y)); expect(Math.min(...y)).toBe(17); expect(Math.max(...y)).toBe(65); expect(Math.max(...F.PLATE.map((r) => Math.round(100 * r.y)))).toBeLessThanOrEqual(68); });
});

describe("section 7: down the bundle", () => {
  it("behind 1 mm: 86 % at seven tenths, 69 % at nine tenths, 17 % at 99 %", () => { const b = F.BALANCE.vacuum.bundle, at = (s: number): string => (100 * b.ratio["1"][b.share.indexOf(s)]!).toFixed(0); expect([at(0.7), at(0.9), at(0.99)]).toEqual(["86", "69", "17"]); for (const w of ["86 %", "69 %", "17 %"]) expect(step(7)).toContain(w); });
  it("the upper scale of the figure", () => { expect([0.8, 0.9, 0.98].map((s) => (100 * F.airLeft(0.01, s)).toFixed(0))).toEqual(["5", "9", "34"]); });
});

describe("section 8: the wet bulb", () => {
  it("both sides agree within 3 % with no film thickness in them", () => { near(F.WET_BALANCE.vapor, F.WET_BALANCE.heat, 0.03); });
  it("the Lewis number is near one and below it; dew point < wet bulb < adiabatic saturation < air", () => { expect(F.WET.Lewis).toBeGreaterThan(0.85); expect(F.WET.Lewis).toBeLessThan(1); expect([F.WET.dewPoint, F.WET.wetBulb, F.WET.adiabatic, F.WET.T]).toEqual([F.WET.dewPoint, F.WET.wetBulb, F.WET.adiabatic, F.WET.T].sort((a, b) => a - b)); });
});

describe("section 9: the vent", () => {
  it("twenty moles of steam per mole of air, then half a mole; the volume falls fourteen times over 18 K", () => {
    const a = F.vent(318), b = F.vent(300); expect(a.r.toFixed(0)).toBe("20"); near(b.r, 0.5, 0.12); expect((a.volume / b.volume).toFixed(0)).toBe("14"); expect(((1 - 300 / 318) * 100).toFixed(0)).toBe("6"); expect(step(9)).toContain("fourteen times");
  });
  it("the pressure is the sum: the recorded moles follow p_sat/(P − p_sat)", () => { for (const T of F.VENT_T) near(F.vent(T).r, F.psat(T) / (F.PURE.vacuum.P - F.psat(T)), 0.02); });
});

describe("the page", () => {
  it("every figure draws its curves for every choice", () => {
    expect(count(createElement(PureFigure), "data-layer")).toBe(4); expect(count(createElement(ProfileFigure), "data-line")).toBe(2); expect(count(createElement(CostFigure), "data-cost")).toBe(8);
    expect(count(createElement(MeasuredFigure), "data-measured")).toBe(6); expect(count(createElement(MeasuredFigure), "data-bar")).toBe(8); expect(count(createElement(BundleFigure), "data-bundle")).toBe(4); expect(count(createElement(VentFigure), "data-panel")).toBe(2);
    for (const p of F.PRESSURES) expect(count(createElement(CurveFigure, { p: p.id }), "data-feed")).toBe(4);
    for (const k of F.FILMS) { const h = html(createElement(CrossingFigure, { film: k })); expect(h).toContain(`data-film="${k}" data-on=""`); expect((h.match(/data-on=/g) ?? []).length).toBe(1); expect((h.match(/data-dot=/g) ?? []).length).toBe(4); }
    for (const n of [createElement(TwoFilmsFigure), createElement(VentFigure), createElement(BundleFigure), createElement(CostFigure), createElement(MeasuredFigure)]) expect(html(n)).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("nine examples, four problems, a quiz of seven, and no broken number", () => {
    expect((page.match(/data-card="/g) ?? []).length).toBe(10); for (let i = 1; i <= 9; i++) expect(plain).toContain(`Example ${i}. `); expect((page.match(/data-problem=/g) ?? []).length).toBe(4);
    expect(CONDENSING_QUIZ.length).toBe(7); expect(new Set(CONDENSING_QUIZ.map((q) => q.correct)).size).toBeGreaterThan(2); expect(CONDENSING_LIMITS.length).toBe(6); expect(plain).not.toMatch(/NaN|undefined|Infinity|\[object/);
  });
  it("the page says whose the balance is, and quotes the refusal of the engine", () => { expect(step(4)).toContain("No unit of the engine solves it"); expect(plain).toContain(F.REFUSAL); expect(F.REFUSAL).toContain("no method applies"); });
});
