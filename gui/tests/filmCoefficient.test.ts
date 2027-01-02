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
  filmCoefficient.test.ts -- the chapter `film-coefficient` (BACKLOG C1062).

  THE DEFECTS THIS WOULD CATCH: a word of the text (which film controls, which
  way a coefficient moves with the temperature difference, how much of a doubt
  survives in the heat, where the coat of a wire stops helping) that a new
  recording contradicts; a resistance that does not add up to the overall
  coefficient on the page; a hand formula of the room typed wrongly; a layer
  drawn out of scale; a figure that breaks at one of the sixteen pairs of flows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/filmCoefficientFacts.js";
import { DoubtFigure, FilmsFigure, LayersFigure, LeverFigure, PhaseFigure, PriceFigure, RoomFigure, SharesFigure, TubeFigure } from "../src/ui/methods/FilmCoefficientFigures.js";
import { DOUBT, FILM_LIMITS, FILM_OPENING, FILM_QUIZ, FILM_STEPS, GAS_DOUBT } from "../src/ui/methods/filmCoefficientLesson.js";
import { FilmCoefficientTool } from "../src/ui/methods/FilmCoefficientTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(FilmCoefficientTool)).replace(/&#x27;/g, "'");
const step = (n: number): string => FILM_STEPS.find((s) => s.n === n)!.body;
const close = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1)).toBeLessThan(rel);
const runs = [...F.GAS_FLOWS.flatMap((g) => F.WATER_FLOWS.map((w) => F.cooler(g, w))), ...Object.values(F.TUBE), ...Object.values(F.SHELL), ...Object.values(F.WALLS).flatMap((w) => Object.values(w)), ...Object.values(F.HALVED), ...Object.values(F.LAWS)];
const { NITROGEN: n, WATERS: w, ROOM: room } = F;

describe("the recorded runs", () => {
  it("in every run the overall coefficient is the reciprocal of the three resistances", () => {
    expect(runs.length).toBeGreaterThan(30);
    for (const r of runs) { close(1 / (r.Ri + r.Rw + r.Ro), r.U, 1e-5); close(r.Ri, 0.019 / (0.016 * r.hi), 1e-6); close(r.Ro, 1 / r.ho, 1e-6); close(F.shares(r).reduce((a, b) => a + b, 0), 1, 1e-9); }
  });
  it("Gnielinski's law, a second route from Re and Pr, gives the published Nusselt numbers; and its author's short form agrees for the gas", () => {
    for (const r of runs) { if (r === F.LAWS.DittusBoelter) { close(r.Nu, 0.023 * r.Re ** 0.8 * r.Pr ** 0.4, 1e-4); continue; }
      const s = r.fG / 8; close(r.Nu, (s * (r.Re - 1000) * r.Pr) / (1 + 12.7 * Math.sqrt(s) * (r.Pr ** (2 / 3) - 1)), 1e-4); }
    close(n.Nu, 0.0214 * (n.Re ** 0.8 - 100) * n.Pr ** 0.4, 0.02);
  });
  it("the conductivity worked back is one number for one fluid", () => { for (const g of F.GAS_FLOWS) close(F.kIn(F.cooler(g)), F.kIn(n), 1e-5); for (const t of F.TIMES) close(F.kIn(F.TUBE[t]!), F.kIn(w), 1e-5); for (const r of runs) close(F.kOut(r), r === n ? 0.608 : F.kOut(r), 0.01); });
});

describe("the words of the sections", () => {
  it("opening: 3400 and 131, four times the water, twice the gas and its power", () => {
    for (const s of ["3400 W", "only 131 W", "the 131 to 135", "lifts it to 216", "grows 7.6 times"]) expect(FILM_OPENING).toContain(s);
    expect(F.power(F.cooler("200")) / F.power(n)).toBeGreaterThan(7);
  });
  it("1: both films count with water, the gas film alone with nitrogen, at every pair of flows", () => {
    const [a, b, c] = F.shares(w); expect(a).toBeGreaterThan(0.3); expect(c).toBeGreaterThan(0.3); expect(b).toBeGreaterThan(0.1);
    for (const g of F.GAS_FLOWS) for (const q of F.WATER_FLOWS) expect(F.shares(F.cooler(g, q))[0]).toBeGreaterThan(0.85);
    expect(w.U / n.U).toBeGreaterThan(20);
  });
  it("2: the gas layer holds nearly the whole drop, and heat's layer is thicker than the viscous one in both", () => { expect(F.shares(n)[0]).toBeGreaterThan(0.9); expect(F.layerIn(w)).toBeGreaterThan(F.sublayer(w)); expect(F.layerIn(n) / F.sublayer(n)).toBeGreaterThan(F.layerIn(w) / F.sublayer(w)); });
  it("3: 66 is the conductivity times the thickness; gas at its fastest has a thinner layer than water at its slowest", () => {
    const k = F.kIn(w) / F.kIn(n), d = F.layerIn(n) / F.layerIn(w); expect((w.hi / n.hi).toFixed(0)).toBe("66"); close(k * d, w.hi / n.hi, 1e-9); expect(k).toBeGreaterThan(17); expect(d).toBeLessThan(4); expect(page).toContain("A factor of 66 taken apart");
    expect(F.layerIn(F.cooler("200"))).toBeLessThan(F.layerIn(F.TUBE["0.25"]!)); expect((w.Re / n.Re) ** 0.8).toBeLessThan(d / 2);
    const gases = F.FILMS.filter((q) => q.k < 0.1), rest = F.FILMS.filter((q) => q.k >= 0.1); expect(gases.map((q) => q.id)).toEqual(["still", "nitrogen"]); expect(Math.max(...gases.flatMap((q) => [...q.h]))).toBeLessThan(Math.min(...rest.flatMap((q) => [...q.h]))); for (const q of F.FILMS) for (const i of [0, 1] as const) close(q.k / q.layer[i], q.h[i], 1e-9);
  });
  it("4: slopes a little below 1, near 2, close to 3; less than twice for about seven times; the turns are the larger part in the short cooler", () => {
    for (const [a, b] of [[F.cooler("25"), F.cooler("200")], [F.TUBE["0.25"]!, F.TUBE["2"]!]] as const) { const s = (of: (r: F.Run) => number): number => F.slope(1, 8, of(a), of(b)); expect(s((r) => r.hi)).toBeGreaterThan(0.7); expect(s((r) => r.hi)).toBeLessThan(0.95); expect(Math.abs(s((r) => r.dP) - 2)).toBeLessThan(0.2); expect(Math.abs(s(F.power) - 3)).toBeLessThan(0.2); }
    for (const [a, b] of [[n, F.cooler("200")], [w, F.TUBE["2"]!]] as const) { expect(b.hi / a.hi).toBeLessThan(2); expect(Math.abs(F.power(b) / F.power(a) - 7.4)).toBeLessThan(0.3); }
    const turns = (r: F.Run, L: number): number => 1 / (1 + (r.fF * L) / 0.016); expect(turns(n, 1.5)).toBeGreaterThan(0.6); expect(turns(w, 4.88)).toBeLessThan(0.5);
    // the pressure drop rebuilt from the friction factor and four velocity heads for each pass
    const rho = (100 / 3600) * 28.013 / n.volume; close(n.dP, ((4 * n.fF * 1.5 * 2) / 0.016 + 8) * 0.5 * rho * n.v ** 2 / 1000, 2e-3);
    for (const r of [n, w]) { const a = F.analogy(r); expect(Math.abs(a.heat / a.friction - 1)).toBeLessThan(1 / 3); }
  });
  it("the water of the text is not pushed beyond the pressure of its feed, and the gas run that is nearly so is named as a tendency", () => { expect(F.cooler("200").dP).toBeGreaterThan(60); expect(F.cooler("200").dP).toBeLessThan(101.3); for (const g of F.GAS_FLOWS) expect(F.cooler(g).dP).toBeLessThan(101.3); expect(page).toContain("nobody would build it"); expect(FILM_LIMITS.find((l) => l.id === "gas-pressure")!.body).toMatch(/not a design value/); });
  it("5: three curves climb and one is flat; stainless is felt by water and not by gas; the share rule", () => {
    expect(F.TUBE["2"]!.U / w.U).toBeGreaterThan(1.15); expect(F.SHELL["2"]!.U / w.U).toBeGreaterThan(1.15); expect(F.cooler("200").U / n.U).toBeGreaterThan(1.6); expect(F.cooler("100", "6000").U / n.U).toBeLessThan(1.03);
    close(F.WALL_K.carbonSteel! / F.WALL_K.SS304!, 3, 0.05); expect(1 - F.WALLS.water.SS304!.U / w.U).toBeGreaterThan(0.15); expect(1 - F.WALLS.gas.SS304!.U / n.U).toBeLessThan(0.01);
    const e = 1e-3; close((F.withFilm(w, 1 + e) / F.withFilm(w, 1) - 1) / e, F.shares(w)[0], 2e-3);
  });
  it("6: condensing falls with the difference as the power -1/4 while the heat grows; boiling climbs with slope 2 and 3", () => {
    const c = F.CONDENSING, b = F.BOILING;
    for (let i = 1; i < c.length; i++) { expect(c[i]!.dT).toBeLessThan(c[i - 1]!.dT); expect(c[i]!.h).toBeGreaterThan(c[i - 1]!.h); expect(c[i]!.Q).toBeLessThan(c[i - 1]!.Q); }
    expect(Math.abs(F.slope(F.LAST(c).dT, c[0]!.dT, F.LAST(c).h, c[0]!.h) + 0.25)).toBeLessThan(0.02); for (const r of c) expect((1e6 * r.k) / r.h).toBeLessThan(75);
    expect(F.slope(b[0]!.dT, F.LAST(b).dT, b[0]!.h, F.LAST(b).h)).toBeCloseTo(2, 2); for (const r of b) expect(r.q / r.qMax).toBeLessThan(0.35); close(b[0]!.q * (F.CEILING.dT / b[0]!.dT) ** 3, b[0]!.qMax, 1e-3); expect(F.CEILING.dT.toFixed(0)).toBe("21");
  });
  it("7: a doubt shrinks from film to overall to heat, and survives in the gas cooler", () => {
    const { Gnielinski: a, DittusBoelter: b } = F.LAWS, film = 1 - DOUBT, U = 1 - b.U / a.U, Q = 1 - b.Q / a.Q; expect(film).toBeGreaterThan(0.13); expect(U).toBeLessThan(film / 2.5); expect(Q).toBeLessThan(U / 2); expect(1 - GAS_DOUBT / n.U).toBeGreaterThan(0.9 * film);
  });
});

describe("the room, by hand", () => {
  const q = room.bare, i = room.input, Pr = q.nu / q.alpha, Ra = (9.81 * (i.Tsurface - i.Troom) * i.pipeD ** 3) / (q.Tfilm * q.nu * q.alpha);
  it("Churchill and Chu recomputed; the same authors' laminar formula is about a tenth lower", () => {
    close(q.Ra, Ra, 1e-5); const Nu = (0.6 + (0.387 * Ra ** (1 / 6)) / (1 + (0.559 / Pr) ** (9 / 16)) ** (8 / 27)) ** 2; close(q.Nu, Nu, 1e-5); close(q.h, (Nu * q.k) / i.pipeD, 1e-5);
    const second = 0.36 + (0.518 * Ra ** 0.25) / (1 + (0.559 / Pr) ** (9 / 16)) ** (4 / 9), low = 1 - second / Nu; expect(low).toBeGreaterThan(0.08); expect(low).toBeLessThan(0.14);
  });
  it("radiation from the fourth powers, the two paths nearly equal, polished metal half the loss", () => {
    close(q.hr * 100, 0.9 * 5.670374e-8 * (393.15 ** 4 - 293.15 ** 4), 1e-5); const share = q.hr / (q.h + q.hr); expect(Math.abs(share - 0.5)).toBeLessThan(0.05); expect(q.lossPolished / q.loss).toBeLessThan(0.55); close(q.loss, (q.h + q.hr) * Math.PI * 0.06 * 100, 1e-5);
  });
  it("nearly all of the resistance is outside; the first centimeters of insulation do most", () => {
    const m = room.perMeter; expect(m.outside / (m.outside + m.steel + m.steam)).toBeGreaterThan(0.99); const at = (t: number): number => F.coat("pipe", t).loss; expect((at(0) - at(25)) / (at(0) - at(100))).toBeGreaterThan(0.9); for (let k = 1; k < room.pipe.length; k++) expect(room.pipe[k]!.loss).toBeLessThan(room.pipe[k - 1]!.loss);
  });
  it("each coat closes its balance, conduction through it equal to the loss outside", () => {
    for (const [kind, D, k] of [["pipe", i.pipeD, i.kInsulation], ["wire", i.wireD, i.kRubber]] as const) for (const r of room[kind].filter((x) => x.mm > 0)) { const o = D + 0.002 * r.mm; close((2 * Math.PI * k * (i.Tsurface - r.Ts)) / Math.log(o / D), r.loss, 1e-4); close((r.hc + r.hr) * Math.PI * o * (r.Ts - i.Troom), r.loss, 1e-4); }
  });
  it("the wire loses most under a coat, sooner than the rule k/h says; its bare coefficient is that of the textbook's table", () => {
    const p = F.WIRE_PEAK; for (const r of room.wire) expect(r.loss).toBeLessThan(p.loss + 1e-3); expect(p.loss / F.coat("wire", 0).loss).toBeGreaterThan(2); expect(p.mm / 1000 + i.wireD / 2).toBeLessThan(F.ruleRadius(p)); close(F.coat("wire", 0).hc, 29, 0.1); expect(i.pipeD / 2).toBeGreaterThan(F.ruleRadius(F.coat("wire", 4))); expect(i.kInsulation / (q.h + q.hr)).toBeLessThan(i.pipeD / 2 / 5);
  });
});

describe("what is typed, and what is said about it", () => {
  it("the numbers in the running text are declared by the chapter or elementary", () => {
    const typed = new Set(FILM_STEPS.map((s) => s.body).join(" ").match(/\d+(\.\d+)?/g)); expect([...typed].sort()).toEqual(["0", "0.1", "0.9", "1", "2", "3", "3.66", "90"].sort());   // 3.66: developed laminar flow, wall at one temperature
  });
  it("the equivalent still layer is not a thing in the fluid; the room is a hand calculation; no measurement of an exchanger", () => {
    expect(step(2)).toMatch(/equivalent still layer/); expect(step(2)).toMatch(/Nobody finds a sharp edge/); expect(FILM_STEPS[7]!.note).toMatch(/hand calculation/); expect(FILM_LIMITS[0]!.body).toMatch(/No exchanger of this chapter is held to a measurement/);
  });
  it("problem 1: only four passes matter, eight times the pressure by hand, and the heat hardly moves", () => {
    const h = F.HALVED, b = h["as shipped"]!, four = h["four passes"]!; expect(four.U / b.U).toBeGreaterThan(1.6); for (const k of ["water x 4", "aluminium", "SS304"]) expect(Math.abs(h[k]!.U / b.U - 1)).toBeLessThan(0.02); expect(four.dP / b.dP).toBeGreaterThan(7); expect(four.dP / b.dP).toBeLessThan(8); expect(four.Q / b.Q).toBeLessThan(1.07); close(four.hi, n.hi, 1e-6);
  });
  it("four distinct options per question, one of them correct", () => { for (const q of FILM_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); for (const s of [...q.steps, q.hintStep!]) expect(FILM_STEPS.some((x) => x.n === s)).toBe(true); } expect(FILM_QUIZ.length).toBe(7); expect(FILM_QUIZ[5]!.feedback).toMatch(/near 21 K/); });
});

describe("the page and its figures", () => {
  it("nine sections, nine examples, five problems", () => {
    expect(FILM_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]); expect([...page.matchAll(/Example (\d+)\. [A-Z]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(5); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("every figure draws at every recorded pair of flows", () => {
    for (const gas of F.GAS_FLOWS) for (const water of F.WATER_FLOWS) for (const fig of [SharesFigure, LeverFigure, TubeFigure]) expect(html(createElement(fig, { gas, water }))).not.toMatch(/NaN|undefined|Infinity/);
    for (const gas of F.GAS_FLOWS) expect(html(createElement(PriceFigure, { gas }))).not.toMatch(/NaN|undefined|Infinity/);
    for (const fig of [LayersFigure, FilmsFigure, PhaseFigure, DoubtFigure, RoomFigure]) expect(html(createElement(fig))).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the tube: each fall is the heat times its resistance, the three make the mean difference Q/(U A), and more water moves only the last step", () => {
    close(F.AREA_OUT, Math.PI * 0.019 * 160 * 1.5, 1e-9);
    for (const g of F.GAS_FLOWS) for (const q of F.WATER_FLOWS) {
      const r = F.cooler(g, q), d = F.falls(r), R = F.whole(r); close(R[0], 1 / (r.hi * F.AREA_IN), 1e-6); close(R[1], Math.log(19 / 16) / (2 * Math.PI * 50 * F.TUBE_LENGTH), 1e-6); close(R[2], 1 / (r.ho * F.AREA_OUT), 1e-6);
      close(d[0] + d[1] + d[2], (1000 * r.Q) / (r.U * F.AREA_OUT), 1e-5); expect(d[0] + d[1] + d[2]).toBeLessThan(60); expect(1000 * (R[0] + R[1] + R[2])).toBeLessThan(1.6);
      const drawn = [...html(createElement(TubeFigure, { gas: g, water: q })).matchAll(/data-fall="([\d.]+)"/g)].map((m) => Number(m[1])); expect(drawn).toEqual(d);
    }
    const a = F.falls(n), b = F.falls(F.cooler("100", "6000")), c = F.whole(F.cooler("200")); expect(b[2]).toBeLessThan(a[2] / 1.9); close(b[0], a[0], 0.02); expect(c[0]).toBeLessThan(0.6 * F.whole(n)[0]); expect(F.cooler("200").Q).toBeGreaterThan(1.8 * n.Q);
  });
  it("the two exchangers stand on one scale, and the enlarged bar says by how much", () => {
    const svg = html(createElement(SharesFigure, { gas: "100", water: "1500" })), bars = [...svg.matchAll(/width="([\d.]+)"[^>]*data-share="([\d.]+)" data-times="(\d+)"/g)].map((m) => ({ w: Number(m[1]), s: Number(m[2]), t: Number(m[3]) })); expect(bars).toHaveLength(9);
    const len = (i: number): number => bars.slice(i, i + 3).reduce((a, q) => a + q.w, 0); close(len(0) / len(3), w.U / n.U, 1e-4); close(len(6) / len(3), bars[6]!.t, 1e-9); expect(svg).toContain(`${bars[6]!.t} times longer`); for (const g of F.GAS_FLOWS) for (const q of F.WATER_FLOWS) expect(1 / F.cooler(g, q).U).toBeLessThan(0.022);
  });
  it("problem 5: ten kilowatts more, by a second route; the water cannot use them", () => {
    const t = F.TEN_KW, r2 = F.cooler("200"), P = n.dP * n.volume; close(t.before, P, 1e-9); close(((t.before + 10) / t.before), t.flow ** (Math.log((r2.dP * r2.volume) / P) / Math.LN2), 1e-9);
    expect(t.flow).toBeGreaterThan(1); expect(t.flow).toBeLessThan(2); close(1 / t.U, n.Ri / t.film + n.Rw + n.Ro, 1e-9); expect(t.noWater / n.U).toBeLessThan(1.06); expect(t.U / n.U).toBeGreaterThan(1.1);
    close(F.GAS_PER_KELVIN, (n.Q / (420 - n.Tout)), 0.01);   // the nitrogen of the case enters at 420 K
  });
  it("the page explains its original case and says no more that a value is shipped", () => { expect(page).not.toMatch(/shipped/); expect(page).toContain("The original case of the gas cooler has nitrogen at 100 and water at 1500 kmol/h"); });
  it("the layers are drawn to scale, and the bore is about seven plots wide", () => {
    const svg = html(createElement(LayersFigure)), layer = [...svg.matchAll(/data-layer-in="([\d.]+)"/g)].map((m) => Number(m[1])); close(layer[0]!, 1000 * F.layerIn(w), 1e-9); close(layer[1]!, 1000 * F.layerIn(n), 1e-9); expect(Math.round(16 / (1.5 + 2 * 0.42))).toBe(7); expect(svg).toContain("about seven times as wide");
  });
});
